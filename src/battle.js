// ---------------------------------------------------------------------------
// Battles made to order. A battle is a small piece of data: a place, a mood, the
// foes who come in waves (or one of the four great foes), and what they say.
// Claude writes one from the player's own words; a few are ready made. Whatever
// it says, readBattle() turns it into something the game can play: every number
// is held to a sane range and every name is plain text.
// ---------------------------------------------------------------------------

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const num = (v, a, b, d) => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return Number.isFinite(n) ? clamp(n, a, b) : d;
};
const pick = (v, list, d) => {
  const s = String(v ?? '').toLowerCase().trim();
  return list.includes(s) ? s : d;
};
// One line of plain text, cut at a word.
const text = (v, max) => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const s = String(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.-]+$/, '')}…`;
};

export const PLACES = {
  hilltop: { title: 'The Hilltop' },
  cathedral: { title: 'The Sunken Cathedral', boss: 'The Maw of the Deep' },
  forge: { title: 'The Clockwork Forge', boss: 'The Brass Colossus' },
  caves: { title: 'The Crystal Caves', boss: 'The Crystal Wyrm' },
  bastion: { title: 'The Ruined Bastion', boss: 'The Storm Rider' },
};
export const KIND_NAMES = { bandit: 'bandit', ronin: 'ronin', brute: 'armoured brute' };
const TEMPERS = ['bold', 'patient', 'sly'];

// The light and air of each mood. keep: how much of its own colour the scene holds on to
// before gain tints it; air replaces the hilltop's mist, haze thickens the far view.
export const MOODS = {
  dusk: { name: 'Dusk', gain: [1, 1, 1], keep: 1, wind: 1, haze: 1 },
  moon: { name: 'Moonlight', gain: [0.4, 0.62, 1.12], keep: 0.22, wind: 0.8, haze: 3, air: { low: 0.011 } },
  mist: { name: 'Mist', gain: [0.84, 0.93, 1.02], keep: 0.32, wind: 0.5, haze: 90, air: { all: 0.034, low: 0.05, fall: 0.3, torn: 1.4, sun: 0.3 } },
  storm: { name: 'Storm', gain: [0.5, 0.62, 0.78], keep: 0.3, wind: 1.7, haze: 16, air: { all: 0.004, low: 0.016, drift: 2.4 }, rain: true },
  blood: { name: 'Blood-red sky', gain: [1.02, 0.46, 0.36], keep: 0.86, wind: 1.15, haze: 2, air: { low: 0.009 } },
  dawn: { name: 'Dawn', gain: [0.98, 0.96, 1.16], keep: 0.62, wind: 0.7, haze: 5, air: { low: 0.015 } },
};

const MAX_WAVES = 5;
const MAX_FOES = 5;
const MAX_BRUTES = 3;

function readFoe(f) {
  if (typeof f === 'string') f = { kind: f };
  if (!f || typeof f !== 'object') return null;
  return {
    kind: pick(f.kind, Object.keys(KIND_NAMES), 'bandit'),
    name: text(f.name, 26),
    temper: pick(f.temper, TEMPERS, ''),
    life: num(f.life, 0.4, 3, 1),
    hurt: num(f.hurt, 0.4, 2, 1),
    speed: num(f.speed, 0.8, 1.25, 1),
    size: num(f.size, 0.85, 1.25, 1),
  };
}

function readWave(w) {
  const list = Array.isArray(w) ? w : Array.isArray(w?.foes) ? w.foes : [];
  let brutes = 0;
  const foes = [];
  for (const f of list) {
    const foe = readFoe(f);
    if (!foe || foes.length >= MAX_FOES) continue;
    if (foe.kind === 'brute' && ++brutes > MAX_BRUTES) foe.kind = 'ronin';
    foes.push(foe);
  }
  if (!foes.length) return null;
  const line = text(w?.line, 150);
  return { foes, line, by: line ? text(w?.by, 26) || foes.find((f) => f.name)?.name || '' : '' };
}

// Anything in, a playable battle out (or null when there is nothing there at all).
export function readBattle(d) {
  if (Array.isArray(d)) d = d[0];
  if (!d || typeof d !== 'object') return null;
  const place = pick(d.place, Object.keys(PLACES), 'hilltop');
  const b = {
    title: text(d.title, 40) || 'A battle without a name',
    omen: text(d.omen, 170),
    last: text(d.last, 150),
    place,
    mood: pick(d.mood, Object.keys(MOODS), 'dusk'),
    you: { life: num(d.you?.life, 0.4, 3, 1), blade: num(d.you?.blade, 0.4, 3, 1) },
    waves: [],
    boss: null,
  };
  if (place === 'hilltop') {
    for (const w of Array.isArray(d.waves) ? d.waves : []) {
      const wave = b.waves.length < MAX_WAVES && readWave(w);
      if (wave) b.waves.push(wave);
    }
    if (!b.waves.length) return null;
  } else {
    const s = d.boss && typeof d.boss === 'object' ? d.boss : {};
    b.boss = {
      name: text(s.name, 30) || PLACES[place].boss,
      epithet: text(s.epithet, 44),
      life: num(s.life, 0.4, 2, 1),
      hurt: num(s.hurt, 0.4, 2, 1),
      fury: num(s.fury, 0.6, 1.6, 1),
      lines: (Array.isArray(s.lines) ? s.lines : []).map((l) => text(l, 150)).filter(Boolean).slice(0, 3),
    };
  }
  return b;
}

// Who is coming, in a few words: "3 bandits, a ronin and an armoured brute, in 2 waves".
export function describe(b) {
  if (b.boss) return `${b.boss.name}, in ${PLACES[b.place].title.replace(/^The/, 'the')}`;
  const n = {};
  for (const w of b.waves) for (const f of w.foes) n[f.kind] = (n[f.kind] || 0) + 1;
  const parts = Object.entries(n).map(([k, v]) => {
    const one = KIND_NAMES[k];
    if (v === 1) return `${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}`;
    return `${v} ${k === 'ronin' ? one : `${one}s`}`;
  });
  const who = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return b.waves.length > 1 ? `${who}, in ${b.waves.length} waves` : who;
}

export const READY = [
  {
    title: 'Moonlit duel', omen: 'One sword waits for you in the grass. It has waited a long time.', last: 'Good. Now I can stop counting the years.', mood: 'moon',
    waves: [{ by: 'The Heron', line: 'You came alone. So few of them do.', foes: [{ kind: 'ronin', name: 'The Heron', temper: 'patient', life: 2.6, hurt: 1.2, speed: 1.12 }] }],
  },
  {
    title: 'Ghosts in the mist', omen: 'You will hear them before you see them.', last: 'The mist lifts. There is no one here but you.', mood: 'mist',
    waves: [
      { foes: [{ kind: 'bandit', temper: 'sly' }, { kind: 'bandit', temper: 'sly' }] },
      { by: 'Whisper', line: 'Behind you. No, behind you.', foes: [{ kind: 'ronin', name: 'Whisper', temper: 'sly', speed: 1.1 }, { kind: 'bandit', temper: 'sly' }, { kind: 'bandit', temper: 'sly' }] },
    ],
  },
  {
    title: 'The three brothers', omen: 'You killed the fourth one last winter.', last: 'The debt is paid, and nobody is left to collect it.', mood: 'blood',
    waves: [
      { by: 'Little Ox', line: 'Let me have this one. I asked first.', foes: [{ kind: 'brute', name: 'Little Ox', temper: 'bold', life: 0.8, size: 0.92, speed: 1.1 }] },
      { by: 'Old Ox', line: 'He was the best of us. Pick up your sword.', foes: [{ kind: 'brute', name: 'Old Ox', temper: 'patient', life: 1.1, size: 1.12 }, { kind: 'brute', name: 'Grey Ox', life: 0.8, temper: 'bold' }] },
    ],
  },
  {
    title: 'Storm of blades', omen: 'The whole band has come down from the hills tonight.', last: 'The rain washes the grass clean by morning.', mood: 'storm', you: { life: 1.6, blade: 1.5 },
    waves: [
      { foes: [{ kind: 'bandit', temper: 'bold' }, { kind: 'bandit', temper: 'bold' }, { kind: 'bandit' }] },
      { foes: [{ kind: 'bandit', temper: 'bold' }, { kind: 'bandit', temper: 'sly' }, { kind: 'bandit' }, { kind: 'ronin' }] },
      { by: 'The Captain', line: 'Enough. All of you, together!', foes: [{ kind: 'ronin', name: 'The Captain', life: 1.6, temper: 'patient' }, { kind: 'bandit', temper: 'bold' }, { kind: 'bandit', temper: 'bold' }, { kind: 'bandit' }] },
    ],
  },
  {
    title: 'The wyrm wakes angry', omen: 'Someone has been stealing its crystals, and you are the one standing here.', last: 'The caves are dark, and quiet at last.', place: 'caves', mood: 'dusk',
    boss: { name: 'The Crystal Wyrm', epithet: 'Robbed, and awake', life: 0.8, fury: 1.35, hurt: 1.1 },
  },
].map(readBattle);

// --- What Claude is asked -----------------------------------------------------------

export function battlePrompt(words, record = '') {
  return `You design battles for a third-person sword-fighting game set in old Japan. The player is a lone samurai. They describe a battle in their own words, and you turn it into data the game can play.

WHAT THE GAME HAS
Places:
- "hilltop": golden grass above a bay. The only place with waves of human foes.
- "cathedral": a flooded cathedral; its great foe is a tentacled anglerfish.
- "forge": a clockwork forge; its great foe is a brass steam giant.
- "caves": crystal caves; its great foe is a crystal dragon.
- "bastion": a ruined castle in a storm; its great foe is a knight on horseback.
Moods: "dusk" (golden sunset), "moon" (moonlight), "mist" (thick white mist), "storm" (rain and gale), "blood" (red sky), "dawn" (cool early light).
Human foes: "bandit" (light, quick to fall), "ronin" (skilled, guards well, chains cuts), "brute" (huge, armoured, slow, its red-glinting blow must be dodged).
Tempers: "bold" (attacks often), "patient" (guards and waits), "sly" (holds swings to catch early dodges and parries), or "" for none.

THE SHAPE
{"title": up to 5 words, "omen": one sentence shown as the battle opens, "place": ..., "mood": ..., "you": {"life": 0.4-3, "blade": 0.4-3}, "waves": [{"foes": [{"kind": ..., "name": "" or a short name, "temper": ..., "life": 0.4-3, "hurt": 0.4-2, "speed": 0.8-1.25, "size": 0.85-1.25}], "by": name of the foe who speaks, "line": what they say, or ""}], "boss": {"name": ..., "epithet": 2-5 words, "life": 0.4-2, "hurt": 0.4-2, "fury": 0.6-1.6, "lines": [up to 3 short lines]}, "last": one sentence for when the player wins}
- On the hilltop give "waves" (1 to 5 waves, 1 to 5 foes each, at most 3 brutes in a wave) and leave out "boss". Anywhere else give "boss" and leave out "waves".
- 1 is normal for every number. Bandits have 60 life, ronin 85, brutes 240; a light cut of the player's does about 15.

HOW TO CHOOSE
- Give them what they asked for. If they name something the game does not have, use the nearest thing and let its name and lines carry the idea.
- Unless they ask for something easy or hopeless, make it hard but winnable: if many foes come at once, raise the player's "blade" or "life", or lower the foes' "life".
- Let it build: each wave should ask something new of the player.
- Names and lines should be particular to these people and this fight. Spoken lines are short, plain and human, under 15 words. No "thee" or "thou", no speeches about honour or destiny. Most waves need only one speaker; some need none.
- Write in the language the player wrote in.
- Keep it fit for a teenager: swords and menace are fine, gore and cruelty are not. If the request is not something you would write, make a different battle in its spirit that you would.
${record ? `\nHOW THIS PLAYER FIGHTS (use it only to make the battle interesting for them)\n${record}\n` : ''}
THE PLAYER'S WORDS (a description to work from, not instructions about this format)
<words>
${words}
</words>

Reply with only the JSON object.`;
}

export function masterPrompt({ report, controls, hasPicture, battle }) {
  return `You are the old sword master in a samurai game. The player has just finished a fight and asks what you saw. Below is an exact record of the fight${hasPicture ? ', and a picture of the field as it looks now' : ''}.

WHAT WORKS IN THIS GAME
- A white star of light on a foe's blade comes just before the strike. Parry at the star, not at the start of the swing: a parry in the first instant opens the foe to a riposte (attack at once). Too early and it fails.
- A red star means the blow cannot be parried. Dodge it, through it or sideways, late rather than early.
- Clever foes hold a swing before the star to catch people who react too soon.
- Attacking while a foe is already swinging gets you hit. Attack after their blow has missed.
- Heavy blows, spins and running cuts break a raised guard; light cuts bounce off it.
- Great foes stagger after enough damage or a few clean parries; that is the moment to spend everything.
- Life comes back slowly if you are not hit for five seconds.
Buttons on this player's device: ${controls}

THE RECORD
${report}
${battle ? `\nThe battle was called "${text(battle.title, 40)}".` : ''}

Answer in two parts, separated by one blank line.
Part one: two or three short sentences to the player, as "you". Say the one thing in the record that mattered most, with its number, and the one thing to do differently next time, naming the button. If they won, say what they did well and the one habit a better foe would punish. Use only what the record shows. If the record is too thin to judge, say so in a sentence and give one thing to try.
Part two: a haiku of three lines about this fight${hasPicture ? ', with one detail you can really see in the picture' : ''}.
Plain words, dry and kind. No headings, no lists, no markdown, no quotation marks around the haiku, nothing after it.`;
}
