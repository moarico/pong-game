// Joins the props of each area into few meshes, near and far versions, and removes broken ones.
import * as THREE from 'three';
import { A } from '../../core/assets.js';

const EMPTY = {};

export const Zones = {
  zone(x, y, z, r, indoor) { const q = { x, y, z, r, indoor, items: [], mesh: null, lod: null }; this.zones.push(q); return q; },

  flushZones() { this.zones = this.zones.filter((z) => z.items.length); for (const z of this.zones) { let r = 4; for (const o of z.items) r = Math.max(r, Math.hypot(o.x - z.x, o.y - z.y, o.z - z.z) + 3); z.r = r; } },

  // ---------- drawing furniture: each area is melted into one mesh when you come near ----------
  melt(z, low) { const l = [false, true].map((g) => this.meld(z, low, g)).filter(Boolean); return l.length ? l : [EMPTY]; },

  meld(z, low, gear) {
    const G = [];
    let nv = 0, ni = 0;
    for (const o of z.items) { if (o.gone || !!A.geo[o.name].gear !== gear) continue; if (low && /^(rug|pic|mirror|pendant|fan|nightstand|coffee)/.test(o.name)) continue; const heavy = o.name === 'logpile' || o.name === 'haybale', g = A.geo[(low || heavy) && A.geo[`${o.name}~`] ? `${o.name}~` : o.name]; G.push([o, g]); nv += g.attributes.position.count; ni += g.index.count; }
    if (!nv) return null;
    const p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), u = new Uint16Array(nv * 2), c = new Uint8Array(nv * 4), ix = new Uint32Array(ni);
    let v = 0, q = 0;
    for (const [o, g] of G) {
      const P = g.attributes.position.array, N = g.attributes.normal.array, Uv = g.attributes.uv.array, C = g.attributes.acol.array, I = g.index.array, m = g.attributes.position.count, co = Math.cos(o.rot), si = Math.sin(o.rot), s = o.s;
      for (let i = 0; i < m; i++) {
        const a = P[i * 3] * s, b = P[i * 3 + 2] * s, w = v + i, id = Math.floor((Uv[i * 2] / 65535) * 8);
        p[w * 3] = o.x + a * co + b * si - z.x; p[w * 3 + 1] = o.y + P[i * 3 + 1] * s - z.y; p[w * 3 + 2] = o.z - a * si + b * co - z.z;
        const na = N[i * 4], nb = N[i * 4 + 2]; n[w * 4] = na * co + nb * si; n[w * 4 + 1] = N[i * 4 + 1]; n[w * 4 + 2] = -na * si + nb * co;
        u[w * 2] = Uv[i * 2]; u[w * 2 + 1] = Uv[i * 2 + 1] * o.amb;
        let r = C[i * 4], gg = C[i * 4 + 1], bb = C[i * 4 + 2];
        if (gear) { const k = C[i * 4 + 3] > 246 ? o.amb : 0; u[w * 2 + 1] = Uv[i * 2 + 1]; if (k) { r *= k; gg *= k; bb *= k; } else r = o.amb * 255; c[w * 4] = r; c[w * 4 + 1] = gg; c[w * 4 + 2] = bb; c[w * 4 + 3] = C[i * 4 + 3]; continue; }
        const t = id === 1 ? o.a : id === 2 ? o.b : null;
        if (t) { const sh = Math.min(1.5, (r * 0.3 + gg * 0.59 + bb * 0.11) / 255 / (id > 1 ? 0.078 : 0.245)) * 255; r = Math.min(255, t[0] * sh); gg = Math.min(255, t[1] * sh); bb = Math.min(255, t[2] * sh); }
        c[w * 4] = r; c[w * 4 + 1] = gg; c[w * 4 + 2] = bb; c[w * 4 + 3] = C[i * 4 + 3];
      }
      if (!low) o.at = [q, I.length, gear];
      for (let i = 0; i < I.length; i++) ix[q + i] = I[i] + v;
      v += m; q += I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2, true)); g.setAttribute('acol', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), z.r);
    const mk = (m, sc) => { const e = new THREE.Mesh(g, m); e.position.set(z.x, z.y, z.z); e.updateMatrix(); e.matrixWorld.copy(e.matrix); e.matrixAutoUpdate = false; sc.add(e); return e; };
    return { g, gear, mesh: mk(gear ? this.mats.gear : this.mats.prop, this.gfx.scene), twin: low ? null : mk(this.mats.propDepth, this.gfx.shadow) };
  },

  drop(z, k) { for (const m of z[k] || []) { if (!m.g) continue; this.gfx.scene.remove(m.mesh); if (m.twin) this.gfx.shadow.remove(m.twin); m.g.dispose(); } z[k] = null; },

  hideProp(o) {
    if (o.gone) return;
    o.gone = true;
    if (o.col) this.world.remove(o.col);
    if (o.signs) this.signs.hide(o.signs);
    const m = o.at && o.zone.full?.find((q) => q.g && q.gear === o.at[2]);
    if (m && o.at) { m.g.index.array.fill(0, o.at[0], o.at[0] + o.at[1]); m.g.index.addUpdateRange(o.at[0], o.at[1]); m.g.index.needsUpdate = true; }
    if (o.zone.lod) this.drop(o.zone, 'lod');
  },

  // furniture standing on a floor that broke
  floorGone(key) { const out = []; this.byCell ||= (() => { const m = new Map(); for (const z of this.zones) for (const o of z.items) if (o.cell) { m.has(o.cell) || m.set(o.cell, []); m.get(o.cell).push(o); } return m; })(); for (const o of this.byCell.get(key) || []) if (!o.gone) out.push(o); return out; },
};
