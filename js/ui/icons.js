// Item pictures, drawn once from the real 3D models with a small painter.
import { A } from '../core/assets.js';
import { WEAPONS } from '../config.js';
import { FIN } from '../game/loot.js';
import { gunModel } from '../game/actor.js';

const cache = new Map(), g255 = (v) => Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255);
function paint(list, w, h, yaw, pitch, tints) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), T = [], cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  c.width = w; c.height = h;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [g, off] of list) {
    const P = g.attributes.position.array, C = g.attributes.acol.array, U = g.attributes.uv.array, I = g.index.array, n = P.length / 3, Q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = P[i * 3], b = P[i * 3 + 1] + off[1], d = P[i * 3 + 2] + off[2], u = a * cy + d * sy, v = -a * sy + d * cy, yy = b * cp - v * sp, zz = b * sp + v * cp; Q[i * 3] = u; Q[i * 3 + 1] = -yy; Q[i * 3 + 2] = zz; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, -yy); y1 = Math.max(y1, -yy); }
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[d] - Q[a], vy = Q[d + 1] - Q[a + 1], vz = Q[d + 2] - Q[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-14) continue; nx /= l; ny /= l; nz /= l; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const k = I[i] * 4, id = Math.floor((U[I[i] * 2] / 65535) * 8); let r = C[k] / 255, gg = C[k + 1] / 255, bb = C[k + 2] / 255; const t = tints && tints.length === 2 && (id === 1 ? tints[0] : id === 2 ? tints[1] : null);
      if (tints && tints.length === 4 && tints[3] > 0) { const l = Math.sqrt(r * 0.3 + gg * 0.59 + bb * 0.11), q = Math.min(1, tints[3]) * 0.6; r += (tints[0] * (0.22 + l * 1.5) - r) * q; gg += (tints[1] * (0.22 + l * 1.5) - gg) * q; bb += (tints[2] * (0.22 + l * 1.5) - bb) * q; }
      if (t) { const s = Math.min(2.6, (r * 0.3 + gg * 0.59 + bb * 0.11) / (id === 2 ? 0.078 : 0.245)); r = t[0] * s; gg = t[1] * s; bb = t[2] * s; }
      const li = 0.42 + 0.75 * Math.max(0, -ny * 0.75 + nz * 0.5 - nx * 0.3) + 0.5 * Math.max(0, -ny * 0.55 + nz * 0.6 + nx * 0.5) ** 12;
      T.push([Q[a + 2] + Q[b + 2] + Q[d + 2], Q[a], Q[a + 1], Q[b], Q[b + 1], Q[d], Q[d + 1], `rgb(${g255(r * li + 0.012)},${g255(gg * li + 0.012)},${g255(bb * li + 0.012)})`]);
    }
  }
  T.sort((a, b) => a[0] - b[0]);
  const s = Math.min((w - 6) / (x1 - x0), (h - 6) / (y1 - y0)), ox = w / 2 - ((x0 + x1) / 2) * s, oy = h / 2 - ((y0 + y1) / 2) * s;
  x.lineWidth = 0.9;
  for (const t of T) { x.fillStyle = x.strokeStyle = t[7]; x.beginPath(); x.moveTo(ox + t[1] * s, oy + t[2] * s); x.lineTo(ox + t[3] * s, oy + t[4] * s); x.lineTo(ox + t[5] * s, oy + t[6] * s); x.closePath(); x.fill(); x.stroke(); }
  return c.toDataURL();
}

export function gunIcon(w, tier) {
  const k = `${w}${tier}`;
  if (!cache.has(k)) { const n = gunModel({ w, tier }), l = [[A.guns[n], [0, 0, 0]]]; if (A.guns[`${n}_pump`]) l.push([A.guns[`${n}_pump`], [0, 0, 0]]); cache.set(k, paint(l, 320, 140, Math.PI / 2 + 0.22, 0.16, FIN[tier])); }
  return cache.get(k);
}
const NAME = { light: 'ammo_light', medium: 'ammo_medium', heavy: 'ammo_heavy', shells: 'ammo_shells', rockets: 'ammo_rockets', wood: 'mat_wood', stone: 'mat_stone', metal: 'mat_metal' };
export function propIcon(id, a, b) {
  const k = `p${id}${a || ''}${b || ''}`;
  if (!cache.has(k)) { const g = A.geo[NAME[id] || id] || A.guns[id]; cache.set(k, g ? paint([[g, [0, 0, 0]]], 120, 120, id === 'pickaxe' ? 1.3 : id === 'glider' ? 0.5 : 0.6, id === 'glider' ? 0.5 : 0.35, a ? [a, b] : null) : ''); }
  return cache.get(k);
}
export const itemIcon = (it) => (it.kind === 'gun' ? gunIcon(it.w, it.tier) : propIcon(it.id));
void WEAPONS;
