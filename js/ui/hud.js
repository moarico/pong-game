// Everything drawn over the game while playing.
import { WEAPONS, HEALS, AMMO, RARITY, MATS, BUILD, MAP } from '../config.js';
import { itemIcon, gunIcon, propIcon } from './icons.js';
import { itemName, itemTier } from '../game/loot.js';
import { PLACES, ROADS, BRIDGES, RIFT } from '../world/island.js';
import { clamp, wrapAngle, angleTo } from '../core/util.js';
import { keyLabel } from '../core/input.js';

const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KEY = { X: 'x', A: 'a', B: 'b', Y: 'y' };
const PIECE = { wall: '<path d="M4 4h24v24H4z M4 12h24M4 20h24M14 4v8M20 12v8M12 20v8"/>', floor: '<path d="M16 7l13 8-13 8L3 15z"/>', ramp: '<path d="M4 27h24V6z M10 27v-5M16 27V16M22 27V11"/>', roof: '<path d="M16 5l13 14-13 8L3 19z M16 5v22"/>' };

export class Hud {
  constructor(app, root) {
    this.app = app; this.root = root;
    root.innerHTML = `
      <div id="tl"><div id="compass"><canvas width="560" height="44"></canvas></div></div>
      <div id="tr"><canvas id="mini" width="360" height="360"></canvas><div id="info"><span class="st"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9h-9z"/></svg><b id="tm"></b></span><span><svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4.5"/><path d="M3 22c0-6 4-9 9-9s9 3 9 9z"/></svg><b id="al"></b></span><span><svg viewBox="0 0 24 24"><path d="M12 2v5M12 17v5M2 12h5M17 12h5M12 5a7 7 0 1 0 .01 0z" fill="none" stroke="currentColor" stroke-width="2.6"/></svg><b id="kl"></b></span></div></div>
      <div id="feed"></div><div id="banner"></div><div id="elim"></div><div id="note"></div>
      <div id="cross"><i></i><i></i><i></i><i></i><u></u></div><div id="mark"><i></i><i></i></div>
      <div id="scope"><div></div></div><div id="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><circle id="rg" cx="50" cy="50" r="42"/></svg><b></b></div>
      <div id="cine"><div>STORMDROP<small></small></div></div><div id="dirs"></div><div id="nums"></div><div id="tags"></div>
      <div id="tgt"><div><i></i></div></div>
      <div id="use"></div><div id="boss" hidden><b></b><div class="sh"><i></i></div><div class="hp"><i></i></div></div>
      <div id="bl"><div class="bar sh"><i></i><b></b></div><div class="bar hp"><em></em><i></i><b></b></div></div>
      <div id="br"><div id="ammo"></div><div id="mats"></div><div id="slots"></div><div id="pieces"></div></div>
      <div id="speed"></div><div id="pick"></div><div id="spec"></div><div id="keys"></div>`;
    this.e = {};
    for (const n of root.querySelectorAll('[id]')) this.e[n.id] = n;
    this.e.cb = root.querySelector('#compass canvas'); this.cx = this.e.cb.getContext('2d'); this.mx = this.e.mini.getContext('2d');
    this.val = {}; this.numL = []; this.dirL = [];
    this.e.mats.innerHTML = MATS.map((m) => `<span data-m="${m}"><img alt=""><b></b></span>`).join('');
    this.e.pieces.innerHTML = ['wall', 'floor', 'ramp', 'roof'].map((p) => `<span data-p="${p}"><svg viewBox="0 0 32 32">${PIECE[p]}</svg><kbd></kbd></span>`).join('');
  }

  // writes to the page only when something changed
  set(k, v, fn) { if (this.val[k] !== v) { this.val[k] = v; fn(v); return true; } return false; }
  txt(id, v) { this.set(id, v, () => { this.e[id].textContent = v; }); }
  kb(k) { return esc(keyLabel(this.app.input.keyOf(k))); }
  key(k, p) { return this.app.input.device === 'pad' ? `<kbd class="pad ${KEY[p] || ''}">${p}</kbd>` : `<kbd>${this.kb(k)}</kbd>`; }

  start(M) {
    this.M = M; this.val = {}; this.numL = []; this.dirL = [];
    for (const n of ['feed', 'banner', 'elim', 'note', 'dirs', 'nums', 'tags', 'use', 'spec', 'pick', 'keys']) this.e[n].innerHTML = '';
    this.e.mats.querySelectorAll('span').forEach((s) => { s.querySelector('img').src = propIcon(s.dataset.m); });
    this.makeMap();
  }

  // ---------- messages from the game ----------
  note(t) { const e = this.e.note; e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  banner(t, c = '') { const e = this.e.banner; e.textContent = t; e.className = ''; void e.offsetWidth; e.className = `on ${c}`; }
  got(it) { const e = $(`<div style="--c:${RARITY[itemTier(it)].color}"><img alt="" src="${itemIcon(it)}"><span>${itemName(it)}${it.n > 1 ? ` <b>+${it.n}</b>` : ''}</span></div>`); this.e.pick.prepend(e); while (this.e.pick.children.length > 4) this.e.pick.lastChild.remove(); setTimeout(() => e.remove(), 2600); }
  gain(m, n) { const s = this.e.mats.querySelector(`[data-m=${m}]`), e = $(`<em>+${n}</em>`); s.append(e); setTimeout(() => e.remove(), 800); }
  feed(by, a, o) {
    const me = this.M.me, n = (x) => `<b class="${x === me ? 'me' : ''}">${esc(x.name)}</b>`, w = WEAPONS[o.how] ? `<img alt="" src="${gunIcon(o.how, 0)}">` : o.how === 'pickaxe' ? 'pickaxed' : o.how === 'truck' || o.how === 'boat' ? 'ran over' : o.how === 'slam' ? 'flattened' : 'eliminated';
    const e = $(`<div>${by ? `${n(by)} ${w}${o.head ? '<s></s>' : ''} ${n(a)}` : `${n(a)} ${o.storm ? 'was lost to the storm' : o.fall ? 'fell too far' : 'is out'}`}</div>`);
    this.e.feed.append(e);
    while (this.e.feed.children.length > 5) this.e.feed.firstChild.remove();
    setTimeout(() => e.remove(), 6500);
  }
  elim(a) { const e = this.e.elim; e.innerHTML = `Eliminated <b>${esc(a.name)}</b><span>${this.M.me.kills}</span>`; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  hurt(d, from) { if (from) this.dirL.push({ x: from.x, z: from.z, t: 1.3, e: this.e.dirs.appendChild($('<i></i>')) }); if (this.dirL.length > 6) this.dirL.shift().e.remove(); }
  target(o) { this.tg = o; this.tgT = 1.1; }

  damage(a, d, head, sh) {
    const e = this.e.mark; e.className = ''; void e.offsetWidth; e.className = `on${head ? ' head' : ''}${a.hp <= 0 ? ' kill' : ''}`;
    let q = this.numL.find((n) => n.a === a && n.t < 0.45);
    if (!q) { q = { a, sum: 0, e: this.e.nums.appendChild($('<b></b>')), ox: (Math.random() - 0.5) * 30 }; this.numL.push(q); }
    q.sum += d; q.t = 0; q.x = a.pos.x; q.y = a.pos.y + 2; q.z = a.pos.z;
    q.e.textContent = q.sum; q.e.className = head ? 'head' : sh ? 'sh' : '';
  }

  // ---------- map ----------
  makeMap() {
    const S = 1408, W = MAP.size, HH = MAP.half, u = S / W, c = (this.map = document.createElement('canvas')), M = this.M, L = M.land, x = c.getContext('2d'), im = x.createImageData(S, S), D = im.data, P = L.paint;
    c.width = c.height = S;
    const Q = S / 2, H = new Float32Array(Q * Q), n = Math.round(Math.sqrt(P.col.length / 4)), f = n / S;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) H[j * Q + i] = L.heightAt((i * 2) / u - HH, (j * 2) / u - HH);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = i >> 1, b = j >> 1, h = H[b * Q + a], hx = H[b * Q + Math.min(Q - 1, a + 1)], hz = H[Math.min(Q - 1, b + 1) * Q + a], o = (j * S + i) * 4, q = (Math.floor(j * f) * n + Math.floor(i * f)) * 4, s = clamp(1.16 + (h - hx) * 0.26 + (h - hz) * 0.32, 0.6, 1.6);
      if (h < 0) { const k = clamp(-h / 9, 0, 1), e = h > -0.5 ? 40 : 0; D[o] = 62 - 44 * k + e; D[o + 1] = 164 - 74 * k + e; D[o + 2] = 196 - 50 * k + e; } else { D[o] = P.col[q] * s; D[o + 1] = P.col[q + 1] * s; D[o + 2] = P.col[q + 2] * s; }
      D[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    x.save(); x.scale(u, u); x.translate(HH, HH);
    for (const r of ROADS) { const p = r.path; x.lineCap = x.lineJoin = 'round'; for (const [w, k] of [[(r.w || 8) + 2, 'rgba(30,34,40,.55)'], [r.w || 8, r.kind === 'dirt' ? '#b08d62' : '#6b7078']]) { x.lineWidth = w; x.strokeStyle = k; x.beginPath(); p.forEach((a, i) => x[i ? 'lineTo' : 'moveTo'](a[0], a[2])); x.stroke(); } }
    for (const b of BRIDGES) { x.fillStyle = '#8a6b48'; x.fillRect(b.x - 5, b.z0, 10, b.z1 - b.z0); }
    const roof = ['#c9604a', '#5a86b8', '#cfa552', '#8f98a6', '#cfc8ba'];
    let i = 0;
    for (const b of M.towns.buildings) if (b.box) { const q = b.box; x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(q.x0 + 1.2, q.z0 + 1.2, q.x1 - q.x0, q.z1 - q.z0); x.fillStyle = roof[i++ % 5]; x.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 0.6; x.strokeRect(q.x0 + 0.3, q.z0 + 0.3, q.x1 - q.x0 - 0.6, q.z1 - q.z0 - 0.6); }
    x.restore();
  }

  // scale: pixels per metre; centre: world position in the middle
  drawMap(x, w, h, cx, cz, k, big) {
    const M = this.M, S = M.storm, me = M.me, X = (v) => (v - cx) * k + w / 2, Z = (v) => (v - cz) * k + h / 2;
    x.fillStyle = '#1a7fb0'; x.fillRect(0, 0, w, h);
    x.imageSmoothingEnabled = true;
    x.drawImage(this.map, X(-MAP.half), Z(-MAP.half), MAP.size * k, MAP.size * k);
    const live = S.phase > 0 || S.state === 'move';
    if (live) { x.save(); x.beginPath(); x.rect(0, 0, w, h); x.moveTo(X(S.cur.x) + S.cur.r * k, Z(S.cur.z)); x.arc(X(S.cur.x), Z(S.cur.z), S.cur.r * k, 0, 7, true); x.fillStyle = 'rgba(112,32,190,.42)'; x.fill('evenodd'); x.restore(); }
    const u = big ? 1.6 : 1.4;
    x.lineWidth = 2 * u; if (live) { x.strokeStyle = '#b06bff'; x.beginPath(); x.arc(X(S.cur.x), Z(S.cur.z), S.cur.r * k, 0, 7); x.stroke(); }
    if (S.next.r > 0) { x.strokeStyle = '#fff'; x.beginPath(); x.arc(X(S.next.x), Z(S.next.z), Math.max(2, S.next.r * k), 0, 7); x.stroke(); if (S.outsideNext(me.pos.x, me.pos.z) || Math.hypot(me.pos.x - S.next.x, me.pos.z - S.next.z) > S.next.r) { const d = Math.hypot(me.pos.x - S.next.x, me.pos.z - S.next.z), t = (d - S.next.r) / d; x.setLineDash([5 * u, 5 * u]); x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(X(me.pos.x), Z(me.pos.z)); x.lineTo(X(me.pos.x + (S.next.x - me.pos.x) * t), Z(me.pos.z + (S.next.z - me.pos.z) * t)); x.stroke(); x.setLineDash([]); } }
    const B = M.bus;
    if (B.d < B.len) { x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2.4 * u; x.setLineDash([10, 7]); x.beginPath(); x.moveTo(X(B.x0 + B.dx * B.d), Z(B.z0 + B.dz * B.d)); x.lineTo(X(B.x0 + B.dx * B.len), Z(B.z0 + B.dz * B.len)); x.stroke(); x.setLineDash([]); x.fillStyle = '#ffd83a'; x.beginPath(); x.arc(X(B.x0 + B.dx * B.d), Z(B.z0 + B.dz * B.d), 6 * u, 0, 7); x.fill(); }
    if (big) { x.textAlign = 'center'; x.lineJoin = 'round'; for (const p of [...PLACES, { name: 'The Rift', s: 1, ...RIFT }, { name: 'Blossom Falls', s: 1, x: -78, z: -92 }, { name: 'Cloudbreak Peak', s: 1, x: 208, z: -236 }, { name: 'Lighthouse', s: 1, x: 172, z: 240 }]) { x.font = `${Math.round(w / (p.s ? 56 : 40))}px "Luckiest Guy", Impact, sans-serif`; x.lineWidth = w / 170; x.strokeStyle = 'rgba(10,20,50,.85)'; x.strokeText(p.name, X(p.x), Z(p.z)); x.fillStyle = p.s ? '#bfe9ff' : '#fff'; x.fillText(p.name, X(p.x), Z(p.z)); } }
    for (const o of M.loot.drops) if (!o.opened) { x.fillStyle = '#38a8ff'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.rect(X(o.x) - 5 * u, Z(o.z) - 5 * u, 10 * u, 10 * u); x.fill(); x.stroke(); }
    for (const b of M.bosses || []) if (b.alive) { const X0 = X(b.brain.home.x), Z0 = Z(b.brain.home.z), r = 8 * u; x.fillStyle = '#d92a3a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(X0, Z0, r, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(X0 - r * 0.6, Z0 + r * 0.4); x.lineTo(X0 - r * 0.65, Z0 - r * 0.4); x.lineTo(X0 - r * 0.28, Z0); x.lineTo(X0, Z0 - r * 0.55); x.lineTo(X0 + r * 0.28, Z0); x.lineTo(X0 + r * 0.65, Z0 - r * 0.4); x.lineTo(X0 + r * 0.6, Z0 + r * 0.4); x.fill(); }
    if (this.pin) { x.fillStyle = '#ff4fa0'; x.strokeStyle = '#fff'; x.lineWidth = 2; const a = X(this.pin.x), b = Z(this.pin.z); x.beginPath(); x.moveTo(a, b); x.lineTo(a - 7 * u, b - 13 * u); x.arc(a, b - 14 * u, 7 * u, Math.PI, 0); x.closePath(); x.fill(); x.stroke(); }
    x.save(); x.translate(X(me.pos.x), Z(me.pos.z)); x.rotate(-M.camS.yaw); x.fillStyle = '#fff'; x.strokeStyle = '#17325e'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -9 * u); x.lineTo(6.5 * u, 7 * u); x.lineTo(0, 3.5 * u); x.lineTo(-6.5 * u, 7 * u); x.closePath(); x.fill(); x.stroke(); x.restore();
  }

  // ---------- each frame ----------
  update(dt) {
    const M = this.M, me = M.me, E = this.e, S = M.storm, C = M.camS, pad = this.app.input.device === 'pad', f = (this.f = (this.f || 0) + 1);
    // health
    this.set('hp', Math.ceil(me.hp), (v) => { const b = E.bl.querySelector('.hp'); b.children[1].style.width = `${v}%`; b.children[0].style.width = `${v}%`; b.children[2].textContent = v; b.classList.toggle('low', v < 30); });
    this.set('sh', Math.ceil(me.shield), (v) => { const b = E.bl.querySelector('.sh'); b.children[0].style.width = `${v}%`; b.children[1].textContent = v; });
    this.txt('al', M.alive); this.txt('kl', me.kills);
    const t = Math.max(0, Math.ceil(S.t));
    this.txt('tm', `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`);
    this.set('sm', S.state, (v) => { E.info.className = v; });
    // slots
    const act = me.building ? 'b' : me.cur, sig = me.slots.map((s) => (s ? `${s.w || s.id}${s.tier ?? ''}${s.kind === 'gun' ? '' : s.n}` : '-')).join() + act + pad;
    this.set('slots', sig, () => {
      const cell = (i, s) => { const r = s ? RARITY[itemTier(s)].color : null; return `<div class="slot${act === i ? ' on' : ''}${s ? '' : ' none'}" style="${r ? `--c:${r}` : ''}">${s ? `<img alt="" src="${itemIcon(s)}">${s.kind !== 'gun' ? `<b>${s.n}</b>` : '<b class="am"></b>'}` : ''}${pad ? '' : `<kbd>${this.kb(`s${i}`)}</kbd>`}</div>`; };
      E.slots.innerHTML = `<div class="slot axe${act === -1 ? ' on' : ''}"><img alt="" src="${propIcon('pickaxe')}">${pad ? '<kbd class="pad y">Y</kbd>' : `<kbd>${this.kb('pick')}</kbd>`}</div>` + me.slots.map((s, i) => cell(i, s)).join('');
      const g = me.gun;
      E.ammo.dataset.on = g ? 1 : 0;
      this.val.am = null; this.val.slotam = null;
    });
    this.set('slotam', me.slots.map((s) => (s && s.kind === 'gun' ? s.ammo : '')).join(), () => { [...E.slots.children].forEach((c, i) => { const b = c.querySelector('.am'); if (b) b.textContent = me.slots[i - 1]?.ammo ?? ''; }); });
    const g = me.gun, d = me.def;
    this.set('am', g ? `${g.ammo}/${me.ammo[d.ammo]}${g.w}${g.tier}` : me.item ? me.item.id + me.item.n : '', () => { E.ammo.innerHTML = g ? `<span style="color:${RARITY[g.tier].color}">${esc(itemName(g))}</span><b class="${g.ammo <= d.mag * 0.25 ? 'low' : ''}">${g.ammo}</b><i>${me.ammo[d.ammo]}</i>` : me.item ? `<span>${itemName(me.item)}</span>` : ''; });
    for (const m of MATS) this.set(`m${m}`, me.mats[m], (v) => { E.mats.querySelector(`[data-m=${m}] b`).textContent = v; });
    this.set('bm', `${me.building}${me.mat}${me.sel}${pad}`, () => {
      E.br.classList.toggle('build', me.building);
      E.mats.querySelectorAll('span').forEach((s) => s.classList.toggle('on', me.building && s.dataset.m === me.mat));
      const k = pad ? { wall: 'RT', floor: 'RB', ramp: 'LT', roof: 'LB' } : { wall: this.kb('wall'), floor: this.kb('floor'), ramp: this.kb('ramp'), roof: this.kb('roof') };
      E.pieces.querySelectorAll('span').forEach((s) => { s.classList.toggle('on', s.dataset.p === me.sel); s.querySelector('kbd').textContent = k[s.dataset.p]; });
    });
    this.crosshair(dt, me, d, C);
    // progress ring for healing and reloading
    const pr = me.healT >= 0 ? me.healT : me.reloadT >= 0 ? me.reloadT : -1;
    E.ring.hidden = pr < 0;
    if (pr >= 0) { E.rg.style.strokeDashoffset = 264 * (1 - pr); const T = me.healT >= 0 && HEALS[me.item?.id] ? HEALS[me.item.id].time : d ? d.reload : 1; E.ring.lastElementChild.textContent = ((1 - pr) * T).toFixed(1); }
    // what can be used
    const n = M.player.near, P = this.app.input;
    const us = !me.alive ? '' : me.mode === 'bus' ? (M.doors ? `${this.key('jump', 'A')} Jump` : '') : me.mode === 'dive' ? `${this.key('jump', 'A')} Open parachute` : me.mode === 'glide' ? `${this.key('jump', 'A')} Cut parachute` : me.mode === 'car' ? `${this.key('use', 'X')} Get out` : n && !me.aiming ? n.item ? `${this.key('use', 'X')}<img alt="" src="${itemIcon(n.item.it)}"><span style="color:${RARITY[itemTier(n.item.it)].color}">${itemName(n.item.it)}<small>${RARITY[itemTier(n.item.it)].name}${n.item.it.n > 1 ? ` ×${n.item.it.n}` : ''}${n.item.it.kind === 'gun' && !me.slots.includes(null) ? ' · swaps held item' : ''}</small></span>` : n.box ? `${this.key('use', 'X')} Open ${n.box.kind === 'chest' ? 'chest' : n.box.kind === 'supply' ? 'supply drop' : 'ammo box'}` : `${this.key('use', 'X')} ${n.car.boat ? `Ride ${n.car.name}` : 'Drive'}` : '';
    this.set('use', us, (v) => { E.use.innerHTML = v; E.use.hidden = !v; E.use.className = n && me.mode === 'ground' ? '' : 'low'; });
    this.set('mode', me.mode, (v) => { this.root.dataset.mode = v; });
    this.set('spd', me.car ? Math.round(Math.abs(me.car.sp) * 2.24) : '', (v) => { E.speed.innerHTML = v === '' ? '' : `${v}<small>mph</small><div><i style="width:${clamp((me.car.hp / me.car.top) * 100, 0, 100)}%"></i></div><div class="nit"><i></i></div><em>${this.key('sprint', 'B')} Boost ${this.key('crouch', 'LB')} Hop ${this.key('jump', 'A')} Drift</em>`; });
    if (me.car) { const i = E.speed.querySelector('.nit i'); if (i) { i.style.width = `${(me.car.nitro * 100).toFixed(0)}%`; i.parentNode.classList.toggle('on', !!me.car.boosting); } }
    // broken thing's health
    if (this.tg && (this.tgT -= dt) > 0 && !this.tg.gone && !this.tg.dead && this.tg.hp > 0) { E.tgt.hidden = false; const o = this.tg, mx = o.max || (o.top = Math.max(o.top || 0, o.hp + 50)); E.tgt.firstChild.firstChild.style.width = `${clamp((o.hp / mx) * 100, 0, 100)}%`; } else E.tgt.hidden = true;
    this.floating(dt, C);
    // the boss you are fighting
    if (f % 4 === 0) { let b = null, bd = 60; for (const q of M.bosses || []) if (q.alive) { const D = Math.hypot(q.pos.x - me.pos.x, q.pos.z - me.pos.z), on = q.brain.foe === me || (q.hitBy === me && M.time - q.lastHit < 6); if (on && D < 90 && D < bd + 30) { bd = D; b = q; } } this.set('boss', b ? `${b.name}|${Math.ceil(b.hp)}|${Math.ceil(b.shield)}` : '', () => { E.boss.hidden = !b; if (!b) return; E.boss.children[0].textContent = b.name; E.boss.children[1].firstChild.style.width = `${(b.shield / b.maxShield) * 100}%`; E.boss.children[2].firstChild.style.width = `${(b.hp / b.maxHp) * 100}%`; }); }
    if (f % 2 === 0) this.compass(C, S, me);
    if (f % 3 === 0) { const x = this.mx; this.drawMap(x, 360, 360, me.pos.x, me.pos.z, me.mode === 'ground' ? 1.7 : 0.9, false); }
    if (M.over && M.watch && M.over.t > 2.5 && !M.over.win) this.set('spec', M.watch.name, (v) => { E.spec.innerHTML = `Spectating <b>${esc(v)}</b>`; });
    void P;
  }

  crosshair(dt, me, d, C) {
    const E = this.e, M = this.M, show = me.alive && me.mode === 'ground' && !M.over, sc = C.scope > 0.6;
    this.set('sc', sc, (v) => { E.scope.hidden = !v; });
    // red dot while aiming, spread lines otherwise
    const kind = !show || sc ? 'no' : me.building ? 'dot' : d ? (me.aiming ? (d.pellets ? 'ring dotr' : 'dotr') : d.pellets ? 'ring' : 'lines') : 'dot';
    this.set('ck', kind, (v) => { E.cross.className = v; });
    if (show && d && !sc) { const px = innerHeight / 2 / Math.tan((C.fov * Math.PI) / 360), r = Math.tan((M.spread(me, d) * Math.PI) / 180) * px; this.sr = this.sr === undefined ? r : this.sr + (r - this.sr) * Math.min(1, dt * 22); const v = Math.round(this.sr * 2) / 2; this.set('cr', v, () => { E.cross.style.setProperty('--r', `${Math.max(4, v)}px`); }); }
    if (this.f % 4 === 0 && show && d) { const { o, d: dir } = M.aimRay(me), h = M.rayActors(o, dir, d.range, me), w = h && M.world.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, h.t, M.seeThrough); this.set('hot', !!(h && !w), (v) => { E.cross.classList.toggle('hot', v); }); E.cross.classList.toggle('hot', !!this.val.hot); }
  }

  floating(dt, C) {
    const M = this.M, cam = M.cam, W = innerWidth, H = innerHeight, v = (this._v ||= cam.position.clone());
    for (let i = this.numL.length - 1; i >= 0; i--) { const q = this.numL[i]; q.t += dt; if (q.t > 1) { q.e.remove(); this.numL.splice(i, 1); continue; } v.set(q.x, q.y + q.t * 0.7, q.z).project(cam); q.e.style.transform = `translate(${((v.x * 0.5 + 0.5) * W + q.ox).toFixed(1)}px,${((0.5 - v.y * 0.5) * H).toFixed(1)}px) translate(-50%,-100%) scale(${q.t < 0.1 ? 1.35 - q.t * 3.5 : 1})`; q.e.style.opacity = v.z > 1 ? 0 : q.t > 0.7 ? (1 - q.t) / 0.3 : 1; }
    for (let i = this.dirL.length - 1; i >= 0; i--) { const q = this.dirL[i]; q.t -= dt; if (q.t <= 0) { q.e.remove(); this.dirL.splice(i, 1); continue; } const a = wrapAngle(angleTo(M.me.pos.x, M.me.pos.z, q.x, q.z) - C.yaw); q.e.style.transform = `rotate(${-a}rad)`; q.e.style.opacity = Math.min(1, q.t * 1.5); }
  }

  compass(C, S, me) {
    const x = this.cx, w = 560, h = 44, deg = ((-C.yaw * 180) / Math.PI + 720) % 360;
    x.clearRect(0, 0, w, h);
    x.textAlign = 'center';
    for (let a = 0; a < 360; a += 15) { const d = ((a - deg + 540) % 360) - 180, X = w / 2 + d * 3.6; if (X < 0 || X > w) continue; const m = a % 45 === 0, k = 1 - Math.abs(d) / 80; x.globalAlpha = Math.max(0, k); x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,10,30,.7)'; x.lineWidth = 4; x.font = m ? '800 23px "Barlow Condensed",sans-serif' : '700 15px "Barlow Condensed",sans-serif'; const t = m ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][a / 45] : a; x.strokeText(t, X, 24); x.fillText(t, X, 24); x.fillRect(X - 1, 30, 2, m ? 8 : 5); }
    x.globalAlpha = 1;
    const mk = (px, pz, c) => { const a = (-angleTo(me.pos.x, me.pos.z, px, pz) * 180) / Math.PI, d = ((a - deg + 900) % 360) - 180, X = clamp(w / 2 + d * 3.6, 8, w - 8); x.fillStyle = c; x.beginPath(); x.moveTo(X, 44); x.lineTo(X - 6, 33); x.lineTo(X + 6, 33); x.fill(); };
    if (this.pin) mk(this.pin.x, this.pin.z, '#ff4fa0');
    for (const o of this.M.loot.drops) if (!o.opened) mk(o.x, o.z, '#38a8ff');
    x.fillStyle = '#ffd83a'; x.beginPath(); x.moveTo(w / 2, 6); x.lineTo(w / 2 - 6, 0); x.lineTo(w / 2 + 6, 0); x.fill();
    void S;
  }
}
void AMMO; void BUILD; void MAP;
