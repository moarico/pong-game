// Puts the ruins on the map: one centrepiece in every named place, aqueducts across the hills, and small sites between.
import { makeRng } from '../core/util.js';
import { Works } from './ruins/works.js';
import { SITES, makePlaces, cityGate, gardens } from './ruins/places.js';
import { AQUEDUCTS, KINDS, aqueduct } from './ruins/wild.js';

const T = 5;

// before the land is painted: keeps street things and grass off the paving
export function claim(towns) {
  towns.sites = SITES; for (const s of SITES) { towns.avoid.push({ x0: s.x - s.r, z0: s.z - s.r, x1: s.x + s.r, z1: s.z + s.r }); if (s.bare) towns.marks.push({ x0: s.x - s.bare, z0: s.z - s.bare, x1: s.x + s.bare, z1: s.z + s.bare, c: [170, 158, 134], soft: 2.5, rough: 1, grass: 0, a: 0.7 }); }
}

// add(site): hands over the finished stone; block: adds something solid
export function ruins(land, world, towns, block, add) {
  const h = (x, z) => land.heightAt(x, z), I = land.isl, road = (x, z) => I.roadD[Math.round((z + I.H) / I.S) * I.V + Math.round((x + I.H) / I.S)] ?? 0, made = [];
  const put = (make, x, z, seed, name) => { const w = new Works(x, z, h, block, makeRng(Math.round(seed) >>> 0)); make(w); add(w.done(), x, w.y, z); made.push([name || make.name, Math.round(x), Math.round(z)]); };
  makePlaces(put);
  const keep = (x, z, r) => towns.avoid.push({ x0: x - r, z0: z - r, x1: x + r, z1: z + r });

  // the city gate stands across the avenue, front gardens before every house in the grove
  const city = towns.layouts.find(([p]) => p.id === 'city'), av = city && city[1].roads[2]; if (av) put((w) => cityGate(w, 5.6), (av[0] + av[2]) / 2, city[0].z + city[0].hz - 3.2, 5, 'gate');
  const grove = towns.layouts.find(([p]) => p.id === 'suburb'); if (grove) { const [p, l] = grove, r = l.roads[0], H = l.b.map((b) => { const [bw, bd] = towns.size(b), s = b[3] === 2 ? -1 : 1; return { x0: b[1], x1: b[1] + bw * T, front: s > 0 ? b[2] + bd * T : b[2], s, road: s > 0 ? r[1] : r[3] }; }); for (let i = 0; i < H.length; i += 5) put((w) => gardens(w, H.slice(i, i + 5)), p.x, H[i].front, 61 + i, 'gardens'); }

  const bare = (x, z, r) => { for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) { const y = h(x + a, z + b); if (world.groundAt(x + a, z + b, y + 40, 0.5) > y + 0.15) return false; } return true; };
  for (const q of AQUEDUCTS) { put((w) => aqueduct(w, q, (x, z) => road(x, z) > 1.9 && bare(x, z, 2)), (q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, q.n * 7, 'aqueduct'); const n = q.n * 2; for (let i = 0; i <= n; i++) keep(q.a[0] + (q.b[0] - q.a[0]) * i / n, q.a[1] + (q.b[1] - q.a[1]) * i / n, 7); }

  // small sites: the flattest free ground first, well apart from each other
  const rng = makeRng(77), spots = [], free = (x, z, r) => road(x, z) > r + 3 && !towns.avoid.some((q) => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);
  for (let x = -270; x <= 270; x += 7) for (let z = -270; z <= 270; z += 7) { const y = h(x, z); if (y < 2.2 || !free(x, z, 6.5)) continue; let d = 0; for (let k = 0; k < 8; k++) d = Math.max(d, Math.abs(h(x + Math.cos(k * 0.785) * 5, z + Math.sin(k * 0.785) * 5) - y)); if (d < 1.9) spots.push([d + rng() * 0.8, x, z]); }
  spots.sort((a, b) => a[0] - b[0]); const taken = made.map((m) => [m[1], m[2]]); let n = 0;
  for (const [, x, z] of spots) { if (n >= 18) break; if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 44) || !bare(x, z, 6)) continue; const [name, r, make] = KINDS[n % KINDS.length]; put((w) => make(w, rng), x, z, 900 + n, name); keep(x, z, r); taken.push([x, z]); n++; }
  return made;
}
