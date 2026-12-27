// Cuts and stacks stone: turned blocks, drums, fluted columns and fire bowls, in the photographed materials of the towns.
import * as THREE from 'three';
import { Geo } from './kit.js';

export const BLOCK = 21, RUBBLE = 6, WORN = 18, PALE = [1.12, 1.07, 0.97], WARM = [1.05, 0.96, 0.82], DARK = [0.82, 0.78, 0.72], MOSS = [0.80, 0.90, 0.62];

export class Mason extends Geo {
  // four corners seen from outside, anticlockwise; works out the way it faces
  q(a, b, c, d, layer, tint, ao) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    this.quad(a, b, c, d, n.map((k) => k / l), layer, tint, ao);
  }

  // a block turned any way: centre, half sizes, then turned about its own axes
  slab(c, h, e, layer, tint, foot = 1) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e[0], e[1], e[2], 'YXZ')), v = new THREE.Vector3(), P = (x, y, z) => { v.set(x * h[0], y * h[1], z * h[2]).applyMatrix4(m); return [c[0] + v.x, c[1] + v.y, c[2] + v.z]; };
    const A = P(-1, -1, -1), B = P(1, -1, -1), C = P(1, -1, 1), D = P(-1, -1, 1), E = P(-1, 1, -1), F = P(1, 1, -1), G = P(1, 1, 1), H = P(-1, 1, 1), s = [foot, foot, 1, 1];
    this.q(D, C, G, H, layer, tint, s); this.q(B, A, E, F, layer, tint, s); this.q(C, B, F, G, layer, tint, s); this.q(A, D, H, E, layer, tint, s); this.q(H, G, F, E, layer, tint, 1); this.q(A, B, C, D, layer, tint, foot * 0.7);
  }

  // stacked rings of [height, radius] around a line from c along a turn; flute cuts grooves into the side
  drum(c, rows, seg, layer, tint, { flute = 0, e = [0, 0, 0], foot = 1, broken = 0 } = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e[0], e[1], e[2], 'YXZ')), v = new THREE.Vector3();
    const at = (i, k) => { const a = (k / seg) * 6.28318, r = rows[i][1] * (k % 2 ? 1 - flute : 1), y = rows[i][0] - (broken && i === rows.length - 1 ? broken * (0.5 + 0.5 * Math.sin(a * 2 + c[0]) + 0.3 * Math.sin(a * 5)) : 0); v.set(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m); return [c[0] + v.x, c[1] + v.y, c[2] + v.z]; };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) this.q(at(i, k + 1), at(i, k), at(i + 1, k), at(i + 1, k + 1), layer, tint, i ? 1 : [foot, foot, 1, 1]);
    const T = rows.length - 1; let y = 0; for (let k = 0; k < seg; k++) y += at(T, k)[1] / seg; v.set(0, rows[T][0] - broken * 0.5, 0).applyMatrix4(m); const mid = [c[0] + v.x, broken ? y : c[1] + v.y, c[2] + v.z];
    for (let k = 0; k < seg; k += 2) this.q(mid, at(T, (k + 2) % seg), at(T, k + 1), at(T, k), layer, tint, 1);
  }

  // a fluted column h high; one that is not full ends in a jagged break
  column(cx, y, cz, h, yaw, full, tint, k = 1) {
    const S = (a) => a.map(([p, r]) => [p, r * k]);
    this.slab([cx, y + 0.2, cz], [1.05 * k, 0.32, 1.05 * k], [0, yaw, 0], BLOCK, PALE, 0.5); this.drum([cx, y + 0.5, cz], S([[0, 0.95], [0.16, 0.95], [0.26, 0.80], [0.36, 0.84], [0.46, 0.72]]), 20, WORN, PALE);
    if (!full) { this.drum([cx, y + 0.94, cz], S([[0, 0.70], [h * 0.5, 0.67], [h - 0.9, 0.64]]), 28, WORN, tint, { flute: 0.13, broken: 0.7 }); return; }
    this.drum([cx, y + 0.94, cz], S([[0, 0.70], [h * 0.45, 0.68], [h - 1.7, 0.58]]), 28, WORN, tint, { flute: 0.13 }); this.drum([cx, y + h - 0.78, cz], S([[0, 0.58], [0.12, 0.70], [0.2, 0.62], [0.42, 0.92], [0.5, 0.92]]), 20, WORN, PALE); this.slab([cx, y + h - 0.1, cz], [k, 0.18, k], [0, yaw, 0], BLOCK, PALE);
  }

  // a stone bowl on a foot, for a fire
  bowl(cx, y, cz) { this.drum([cx, y, cz], [[0, 0.42], [0.1, 0.42], [0.16, 0.22], [0.75, 0.18], [0.85, 0.34], [1.12, 0.58], [1.2, 0.56], [1.06, 0.42]], 16, WORN, DARK, { foot: 0.6 }); }
}
