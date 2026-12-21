// Build-time source of the roof toppers (origin on the roof, y up).
import { contour, box, smin } from './sdf.js';
import { M } from './materials.js';

export const TOPPER_NAMES = ['crown', 'tophat', 'halo', 'cone', 'fin', 'party'];
export function buildTopper(name) {
  const out = { pos: [], nrm: [], mat: [], idx: [] };
  const rad = (x, z) => Math.hypot(x, z);
  const C = 0.6;
  switch (name) {
    case 'crown': {
      const f = (x, y, z) => { const r = rad(x, z), a = Math.atan2(z, x), t = Math.abs((((a * 7) / Math.PI) % 2 + 2) % 2 - 1); return Math.max(Math.abs(r - 7.6 - y * 0.1) - 0.55, -y, y - 4.4 - t * 5) * 0.75; };
      contour(out, f, [-0.6, -1, -10, 10, 11, 10], C * 0.85, M.GOLD);
      contour(out, (x, y, z) => { let d = 1e3; for (let i = 0; i < 7; i++) { const a = ((i * 2) / 7) * Math.PI + Math.PI / 7; d = Math.min(d, Math.hypot(x - Math.cos(a) * 8.5, y - 10, z - Math.sin(a) * 8.5) - 1.05); } return d; }, [-0.6, 8, -11, 11, 12, 11], C, M.CALIPER);
      break;
    }
    case 'tophat':
      contour(out, (x, y, z) => { const r = rad(x, z); return smin(Math.max(Math.hypot(Math.max(r - 6.4, 0), Math.max(Math.abs(y - 6.6) - 6, 0)) - 0.6), Math.max(r - 11, Math.abs(y - 0.7 - r * r * 0.006) - 0.5), 0.8); }, [-0.6, -1, -12, 12, 15, 12], 0.7, M.GLOSS);
      contour(out, (x, y, z) => Math.max(Math.abs(rad(x, z) - 6.8) - 0.6, Math.abs(y - 2.9) - 1.3), [-0.6, 0, -9, 9, 6, 9], 0.7, M.CALIPER);
      break;
    case 'halo':
      contour(out, (x, y, z) => Math.hypot(rad(x, z) - 8, y - 9) - 0.9, [-0.6, 7, -10, 10, 11, 10], 0.6, M.GOLD);
      break;
    case 'cone':
      contour(out, (x, y, z) => smin(Math.max(rad(x, z) - 6 + y * 0.36, -y, y - 15) * 0.9, box(x, y, z, 0, 0.7, 0, 8.2, 0.8, 8.2, 0.5), 0.6), [-0.6, -1, -10, 10, 17, 10], 0.75, M.TAIL);
      contour(out, (x, y, z) => Math.max(rad(x, z) - 6.25 + y * 0.36, Math.abs(y - 7.6) - 1.8) * 0.9, [-0.6, 4, -6, 6, 11, 6], 0.65, M.CHROME);
      break;
    case 'fin':
      contour(out, (x, y, z) => Math.max(Math.abs(x) - 1.5 + y * 0.07, -y, Math.hypot(y - 0, z + 13) - 20, 11 - Math.hypot(y - 6, z + 16)) * 0.8, [-0.6, -1, -14, 3, 18, 10], 0.65, M.PLASTIC);
      break;
    case 'party':
      contour(out, (x, y, z) => Math.max(rad(x, z) - 6.2 + y * 0.4, -y, y - 15.4) * 0.9, [-0.6, -1, -8, 8, 17, 8], 0.7, M.ACCENT);
      contour(out, (x, y, z) => Math.hypot(x, y - 15.4, z) - 1.9, [-0.6, 12, -3, 3, 19, 3], 0.6, M.GOLD);
      break;
    default:
  }
  return out;
}

