// Panel lines and artwork for each body, drawn flat with the canvas API and projected onto the
// car: red = shut line, green = accent colour, blue = white lettering.
// Atlas rows (top to bottom): left side, right side, top, front + rear.
import * as THREE from 'three';
import { FONT } from '../textures.js';

export const DECALS = {
  none: { label: 'Clean', blurb: 'No artwork' },
  stripes: { label: 'Twin Stripe', blurb: 'Racing stripes nose to tail' },
  flash: { label: 'Bolt', blurb: 'Lightning down the flanks' },
  flames: { label: 'Hot Rod', blurb: 'Flames from the front wheels' },
  hex: { label: 'Hexed', blurb: 'Fading honeycomb' },
  shards: { label: 'Shards', blurb: 'Angular two-tone' },
  waves: { label: 'Riptide', blurb: 'Curling waves' },
  team: { label: 'Works Team', blurb: 'Number and sponsor livery' },
};
export const DECAL_KEYS = Object.keys(DECALS);

const W = 1024, SIDE = 256, TOP = 358, END = 154, H = SIDE * 2 + TOP + END;
const PX = W / 136, PY = SIDE / 68, TX = TOP / 96;

// shut lines per body: side view strokes in (z, y), top view strokes in (z, x), circle caps in (z, y)
const LINES = {
  comet: {
    side: [[[27.5, 21.5], [25.5, 8], [22, -5], [-6, -5], [-10, 6], [-8.8, 22]], [[-8.8, 22], [-8.4, 36.6]], [[60, 14], [56, 4]]],
    top: [[[64, 17], [38, 21], [31, 21.5]], [[31, 0], [31, 21.5]], [[-36, 0], [-36, 17], [-47, 18]]], cap: [[-24, 19]],
  },
  quadra: {
    side: [[[28, 19], [28, -5], [-9, -5], [-10.8, 8], [-10.8, 35.6]], [[70, 10], [30, 10]], [[28, 10], [-46, 10]], [[-38, 24], [-46, 8]]],
    top: [[[70, 27], [33, 27]], [[33, 0], [33, 27]], [[-39, 0], [-39, 26], [-46, 26]]], cap: [[-40, 17]],
  },
  stiletto: {
    side: [[[34, 14], [24, 6], [21, -7], [-6, -7], [-4, 10], [-14, 21]]],
    top: [[[68, 10], [52, 17], [44, 18]], [[44, 0], [44, 18]], [[-18, 0], [-18, 14], [-47, 16]]], cap: [[-30, 19]],
  },
  bruiser: {
    side: [[[29, 22], [29, -4], [-11, -4], [-12.4, 10], [-12.4, 38]], [[-16, 22], [-16, -4]], [[70, 9], [-48, 9]]],
    top: [[[70, 24], [34, 24]], [[34, 0], [34, 24]]], cap: [[-34, 18]],
  },
  marlin: {
    side: [[[17, 18], [16, -5], [-16, -5], [-18.6, 8], [-17, 30.4]], [[62, 11], [58, -3]]],
    top: [[[70, 26], [24, 24]], [[22, 0], [22, 24]], [[-40, 0], [-40, 24], [-52, 26]]], cap: [[-36, 18]],
  },
};
const BELT = { comet: [15, 22], quadra: [13, 19], stiletto: [9, 14], bruiser: [14, 21], marlin: [12, 17] };

function make(body, decal, number, size) {
  const c = document.createElement('canvas');
  const k = size / W;
  c.width = size; c.height = Math.round(H * k);
  const g = c.getContext('2d');
  g.scale(k, k);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const L = LINES[body] || LINES.comet;
  // art first, lines over it; additive so channels do not disturb each other
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round'; g.lineCap = 'round';
  // --- side view helper: draws once for each flank. fn gets (g, right) in car uu, z right, y up
  const side = (fn) => {
    for (const r of [0, 1]) {
      g.save();
      g.beginPath(); g.rect(0, r * SIDE, W, SIDE); g.clip();
      g.translate(0, (r + 1) * SIDE);
      if (r) { g.translate(W, 0); g.scale(-1, 1); }
      g.scale(PX, -PY); g.translate(56, 17);
      fn(g, r);
      g.restore();
    }
  };
  const top = (fn) => {
    g.save();
    g.beginPath(); g.rect(0, SIDE * 2, W, TOP); g.clip();
    g.translate(0, SIDE * 2 + TOP / 2); g.scale(PX, -TX); g.translate(56, 0);
    fn(g);
    g.restore();
  };
  const ends = (fn) => {
    for (const r of [0, 1]) {
      g.save();
      g.beginPath(); g.rect(r * W / 2, SIDE * 2 + TOP, W / 2, END); g.clip();
      g.translate(r * W / 2 + W / 4, H); g.scale(W / 2 / 96, -END / 68); g.translate(0, 17);
      fn(g, r);
      g.restore();
    }
  };
  const text = (s, x, y, h, flip, italic = true) => { // upright text in uu space
    g.save(); g.translate(x, y); g.scale(flip ? -1 : 1, -1);
    g.font = `${italic ? 'italic ' : ''}800 ${h}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, 0, 0); g.restore();
  };
  const poly = (pts) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
  const A = '#00ff00', WHT = '#0000ff';
  const [b0, b1] = BELT[body] || BELT.comet;
  switch (decal) {
    case 'stripes':
      g.fillStyle = A;
      top(() => { for (const s of [-1, 1]) g.fillRect(-56, s > 0 ? 2.4 : -9.6, 136, 7.2); g.fillRect(-56, 10.8, 136, 0.8); g.fillRect(-56, -11.6, 136, 0.8); });
      ends(() => { g.fillRect(2.4, -17, 7.2, 68); g.fillRect(-9.6, -17, 7.2, 68); g.fillRect(10.8, -17, 0.8, 68); g.fillRect(-11.6, -17, 0.8, 68); });
      side(() => { g.fillRect(-56, -6.6, 136, 1.8); });
      break;
    case 'flash':
      g.fillStyle = A;
      side(() => {
        poly([[78, b0 - 3], [40, b1 - 1], [44, b1 - 6], [12, b1 - 2], [17, b1 - 9], [-20, b1 - 4], [-14, b1 - 12], [-56, b1 - 3], [-56, b1 - 9], [-8, b0 - 13], [-13, b0 - 6], [24, b0 - 15], [19, b0 - 8], [50, b0 - 11], [46, b0 - 6]]);
        g.fillStyle = WHT; g.globalAlpha = 0.9; poly([[60, b0 - 2.4], [18, b0 - 2.6], [23, b0 - 5.6], [-10, b0 - 3], [-4, b0 - 7], [-40, b0 - 1], [-10, b0 - 5.4], [-15, b0 - 1.6], [16, b0 - 4.2], [12, b0 - 1]]); g.globalAlpha = 1; g.fillStyle = A;
      });
      top(() => { for (const s of [-1, 1]) poly([[80, 4 * s], [44, 12 * s], [48, 7 * s], [20, 14 * s], [24, 9 * s], [-14, 16 * s], [-56, 12 * s], [-56, 7 * s], [-10, 9 * s], [-6, 4 * s], [26, 4 * s], [22, 1.5 * s]]); });
      break;
    case 'flames': {
      g.fillStyle = A;
      const lick = (x0, y0, len, h, dir) => { g.beginPath(); g.moveTo(x0, y0 - h); g.bezierCurveTo(x0 - len * 0.35, y0 - h * 1.1, x0 - len * 0.5, y0 + h * 0.8 * dir, x0 - len, y0 + h * 0.5 * dir); g.bezierCurveTo(x0 - len * 0.6, y0 + h * 0.3 * dir, x0 - len * 0.4, y0 + h * 0.9, x0, y0 + h); g.fill(); };
      side(() => { g.fillRect(56, -17, 30, 60); lick(58, b1 - 1, 70, 5, 0.4); lick(58, b0 - 4, 96, 5.5, 0.6); lick(58, b0 - 13, 74, 5.5, -0.4); lick(58, b0 - 20, 48, 4.5, 0.6); });
      top(() => { g.fillRect(60, -48, 30, 96); for (const [y, l] of [[0, 34], [-9, 48], [9, 48], [-18, 40], [18, 40], [-28, 62], [28, 62], [-38, 44], [38, 44]]) lick(62, y, l, 5.2, y >= 0 ? 0.5 : -0.5); });
      ends((_, r) => { if (!r) g.fillRect(-48, -17, 96, 68); });
      break;
    }
    case 'hex': {
      const hexes = (x0, x1, y0, y1, s, dens) => {
        for (let r = 0, y = y0; y < y1; y += s * 1.5, r++) for (let x = x0 + (r % 2) * s * 0.866; x < x1; x += s * 1.732) {
          const v = dens(x, y);
          if (v <= 0.04) continue;
          g.beginPath();
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * 0.96 * v, y + Math.sin(a) * s * 0.96 * v); }
          g.closePath(); g.fill();
        }
      };
      g.fillStyle = A;
      side(() => hexes(-56, 80, -17, 30, 3.1, (x) => Math.min(1, Math.max(0, (22 - x) / 62))));
      top(() => hexes(-56, 80, -48, 48, 3.1, (x) => Math.min(1, Math.max(0, (22 - x) / 62))));
      ends((_, r) => { if (r) hexes(-48, 48, -17, 51, 3.1, () => 1); });
      break;
    }
    case 'shards':
      g.fillStyle = A;
      side(() => { poly([[-56, 60], [6, 60], [-14, b1 - 4], [2, b1 - 6], [-26, b0 - 14], [-4, b0 - 17], [-20, -20], [-56, -20]]); poly([[18, b1 - 1], [30, b1 - 3], [8, b0 - 18], [2, b0 - 18]]); poly([[38, b1 - 4], [44, b1 - 6], [28, b0 - 16], [25, b0 - 16]]); });
      top(() => { poly([[-56, 48], [-6, 48], [-20, 20], [2, 10], [-16, 0], [2, -10], [-20, -20], [-6, -48], [-56, -48]]); poly([[80, 5], [56, 14], [40, 0], [56, -14], [80, -5], [66, 0]]); });
      ends((_, r) => { if (r) g.fillRect(-48, -17, 96, 68); });
      break;
    case 'waves':
      g.strokeStyle = A; g.fillStyle = A;
      side(() => { for (let i = 0; i < 4; i++) { g.lineWidth = 3.2 - i * 0.6; g.beginPath(); g.moveTo(-58, b0 - 18 + i * 6.4); for (let x = -58; x <= 60; x += 2) g.lineTo(x, b0 - 18 + i * 6.4 + Math.sin(x * 0.09 + i * 1.2) * (2.6 + i * 0.6) - Math.max(0, x) * 0.05); g.stroke(); } g.fillRect(-56, -20, 136, b0 - 1); });
      top(() => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.lineWidth = 3.4 - i * 0.7; g.beginPath(); for (let x = -58; x <= 80; x += 2) g.lineTo(x, s * (36 - i * 7 + Math.sin(x * 0.09 + i * 1.2) * 2.6)); g.stroke(); } });
      break;
    case 'team':
      g.fillStyle = A;
      side(() => { poly([[-56, b1 - 1], [-20, b1 - 1], [-34, -20], [-56, -20]]); poly([[-16, b1 - 1], [-12, b1 - 1], [-26, -20], [-30, -20]]); g.fillRect(-26, -6.4, 110, 1.8); });
      top(() => { poly([[-56, 48], [-24, 48], [-30, 0], [-24, -48], [-56, -48]]); g.fillRect(38, -14, 24, 28); });
      g.fillStyle = WHT;
      side((_, r) => { text(String(number), 7, b0 - 8.4, 14, !r); text('OCTA', 58, b0 - 6.4, 4.6, !r); text('NITRO', -40, b0 - 2, 5.4, !r); });
      top(() => { g.save(); g.translate(50, 0); g.rotate(-Math.PI / 2); text(String(number), 0, 0, 19, false); g.restore(); });
      break;
    default:
  }
  g.globalCompositeOperation = 'source-over';
  // shut lines, drawn as pure red over whatever is there
  const line = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); };
  g.strokeStyle = '#ff0000'; g.fillStyle = '#ff0000';
  side((_, r) => {
    for (const s of L.side) line(s, 0.42);
    g.lineWidth = 0.4;
    if (!r) for (const [z, y] of L.cap) { g.beginPath(); g.arc(z, y - 3, 2.1, 0, 7); g.stroke(); }
    // door handle
    const d = L.side[0]; g.fillRect((d[d.length - 1][0]) + 2.4, b0 - 1.2, 5.4, 0.9);
  });
  top(() => { for (const s of L.top) { line(s, 0.42); line(s.map(([a, b]) => [a, -b]), 0.42); } });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const cache = new Map();
// number only matters for the livery that shows it
export function decalTexture(body, decal, number, quality) {
  const size = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 1536;
  const key = [body, decal, decal === 'team' ? number : 0, size].join('|');
  let e = cache.get(key);
  if (!e) { e = make(body, decal, number, size); cache.set(key, e); }
  return e;
}
