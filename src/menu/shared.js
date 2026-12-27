// Element helper and lists shared by the menu screens.

export function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const MODES = {
  solo: { title: 'PLAY VS CPU', humans: 1 },
  versus: { title: '2 PLAYERS: VERSUS', humans: 2 },
  coop: { title: '2 PLAYERS: CO-OP', humans: 2 },
};

export const GAME_MODES = [
  { label: 'Soccar', value: 'soccar', blurb: 'Classic car soccer. Hit the ball into the other goal.' },
  { label: 'Basketball', value: 'hoops', blurb: 'On the indoor court. Hit the ball toward the hoop and it lobs up: drop it through the rim.' },
  { label: 'Snow Day', value: 'snowday', blurb: 'Ice hockey with cars: a flat puck on a frozen rink.' },
  { label: 'Rumble', value: 'rumble', blurb: 'Grappling hooks, tornadoes, haymakers and more power-ups.' },
  { label: 'Spike Rush', value: 'spikerush', blurb: 'Touch the ball and it sticks to you. Carry it in, but carriers can be blown up.' },
  { label: 'Heatseeker', value: 'heatseeker', blurb: 'The ball curves toward the goal and gets faster with every hit.' },
];

export const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export const list = (o) => Object.entries(o).map(([value, v]) => ({ value, label: v.label, blurb: v.blurb || '' }));

export const ramp = (b) => (b.style === 3 ? 'linear-gradient(90deg,#ff3b3b,#ffd23b,#3bff7a,#3bc8ff,#a03bff)' : b.core ? `linear-gradient(90deg,${[b.core, b.mid, b.end].map((c) => `rgb(${c.map((x) => Math.round(255 * Math.pow(Math.min(1, x), 0.45))).join(',')})`).join(',')})` : 'linear-gradient(90deg,#fff,#2f7bff 45%,#ff7a1a)');
