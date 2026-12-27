// What Claude may build for the game, and the checks that turn its answers into something safe
// to play. Nothing Claude writes is used without passing through here.
import { MUTATORS, cleanMutators } from '../config.js';
import { MAPS } from '../maps.js';
import { ITEMS, ITEM_KEYS } from '../physics/modes.js';
import { TACTICS } from '../ai/tactics.js';
import { BODIES, WHEELS, FINISHES, PAINTS, ACCENTS, BOOSTS, EXPLOSIONS, TOPPERS, DECALS, cleanLook } from '../gfx/car/looks.js';

export const MATCH_IDEAS = ['Surprise me', 'Moon football', 'Demolition derby', 'Giant ball, tiny team', 'Revenge match against a dirty team', 'Slow motion on ice', 'Rocket fuel: everything too fast', 'Storm at night, everything on the line', 'Basketball madness', 'Practice for a beginner'];
export const CAR_IDEAS = ['Surprise me', 'Street racer at midnight', 'Ice cold', 'Old-school muscle', 'Fire breathing', 'Clean and expensive', 'Rally car that has seen things', 'Loud and lucky'];

const TIMES = ['sunset', 'day', 'night', 'cycle'], WEATHER = ['clear', 'cloudy', 'rain', 'storm', 'fog', 'snow'];
const MODES = { soccar: 'classic', hoops: 'basketball, always indoors', snowday: 'flat puck on ice', rumble: 'power-ups', spikerush: 'the ball sticks to whoever touches it', heatseeker: 'the ball homes in on goals' };

export const line = (s, max) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>{}]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.-]+$/, '') + '…';
};
export const driverName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} '-]/gu, '').replace(/'/g, '’').trim().slice(0, 12).trim();
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const one = (v, list, or) => (list.includes(v) ? v : or);
const near = (v, list, or) => { const n = Number(v); return Number.isFinite(n) ? list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : or; };

const menu = (o) => Object.entries(o).map(([k, v]) => `${k} (${v.blurb || v.label})`).join(', ');
export const MATCH_SHAPE = `{"name": up to 4 words, "pitch": one short plain sentence on what makes it fun, "gameMode": one of ${Object.entries(MODES).map(([k, v]) => `${k} (${v})`).join(', ')}, "map": one of ${menu(MAPS)}, "timeOfDay": ${TIMES.join('|')} (stadium and frost only), "weather": ${WEATHER.join('|')} (stadium only), "teamSize": 1-3, "duration": seconds, one of 60 180 300 420, "difficulty": rookie|pro|allstar, "items": all or one of ${ITEM_KEYS.join(' ')} (rumble only), "mutators": {only the ones you change: ${Object.entries(MUTATORS).map(([k, m]) => `"${k}": ${m.options.map((o) => JSON.stringify(o[0])).join('|')}`).join(', ')}}, "rivals": [teamSize drivers: {"name": one word up to 10 letters, "car": one of ${Object.keys(BODIES).join(' ')}, "style": ${Object.entries(TACTICS).map(([k, t]) => `${k} (${t.about})`).join(', ')}, "about": up to 7 words}], "mates": [teamSize minus 1 names]}`;
const RULES = 'Reply with only one JSON object, no other text. Use only the listed values. Write simple, natural English for a young player: no slogans, no hype words, no emoji. Never use names of real people, teams or companies as driver names.';

export const matchPrompt = (idea, level, last) => `You design matches for a car football video game in the style of Rocket League. The player asked for: "${line(idea, 300)}".
Build one match that really delivers that idea through its rules, place and rivals. Change 2 to 4 mutators at most, so it stays playable; boostPower 10 and speed changes are extreme. The player's usual CPU level is ${level}; stay near it unless the idea says otherwise.${last ? ` Make it clearly different from the last one, "${line(last, 40)}".` : ''}
${RULES}
Shape: ${MATCH_SHAPE}`;

export const carPrompt = (idea, last) => `You style cars in the garage of a car football video game. The player asked for: "${line(idea, 300)}".
Choose parts that go together and fit that idea. A real, believable car beats a costume: decals and toppers only when the idea calls for them.${last ? ` Make it clearly different from the last one, "${line(last, 40)}".` : ''}
${RULES}
Shape: {"name": up to 3 words, "why": one short sentence, "body": one of ${menu(BODIES)}, "paint": one of ${PAINTS.map((p) => p[0]).join(', ')} (each has a blue-team and an orange-team colour), "accent": one of ${ACCENTS.map((a) => a[0]).join(', ')}, "finish": one of ${FINISHES.map((f) => f.key).join(', ')}, "decal": one of ${menu(DECALS)}, "wheel": one of ${menu(WHEELS)}, "boost": one of ${menu(BOOSTS)}, "explosion": one of ${menu(EXPLOSIONS)}, "topper": one of ${Object.keys(TOPPERS).join(' ')}}`;

export function cleanMatch(a) {
  if (!a || typeof a !== 'object') return null;
  const gameMode = one(a.gameMode, Object.keys(MODES), 'soccar');
  const m = { ...(a.mutators && typeof a.mutators === 'object' ? a.mutators : {}) };
  for (const [k, d] of Object.entries(MUTATORS)) if (typeof d.options[0][0] === 'number' && k in m) m[k] = Number(m[k]);
  const teamSize = near(a.teamSize, [1, 2, 3], 1);
  const seen = new Set();
  const named = (list) => (Array.isArray(list) ? list : []).slice(0, 3).map((r) => {
    const o = r && typeof r === 'object' ? r : { name: r };
    let name = driverName(o.name);
    if (seen.has(name.toLowerCase())) name = '';
    seen.add(name.toLowerCase());
    return { name, car: has(BODIES, o.car) ? o.car : null, style: has(TACTICS, o.style) ? o.style : 'balanced', about: line(o.about, 48) };
  });
  return {
    name: line(a.name, 32) || 'Custom match', pitch: line(a.pitch, 140), gameMode,
    map: gameMode === 'hoops' ? 'hoops' : one(a.map, Object.keys(MAPS), 'stadium'),
    sky: { timeOfDay: one(a.timeOfDay, TIMES, 'sunset'), weather: one(a.weather, WEATHER, 'clear') },
    teamSize, duration: near(a.duration, [60, 180, 300, 420], 180), difficulty: one(a.difficulty, ['rookie', 'pro', 'allstar'], 'rookie'),
    items: ITEM_KEYS.includes(a.items) ? a.items : 'all', mutators: cleanMutators(m), rivals: named(a.rivals).slice(0, teamSize), mates: named(a.mates).slice(0, teamSize - 1),
  };
}

export function cleanCar(a) {
  if (!a || typeof a !== 'object') return null;
  const at = (list, v, key) => Math.max(0, list.findIndex((x) => String(x[key]).toLowerCase() === String(v).toLowerCase()));
  return {
    name: line(a.name, 28) || 'Custom car', why: line(a.why, 120),
    look: cleanLook({ body: a.body, paint: at(PAINTS, a.paint, 0), accent: at(ACCENTS, a.accent, 0), finish: at(FINISHES, a.finish, 'key'), decal: a.decal, wheel: a.wheel, wheelTint: 0, boost: a.boost, explosion: a.explosion, topper: a.topper }),
  };
}

// the rules of a match in the words the menus use
export function matchFacts(m) {
  const map = MAPS[m.map], out = [map.label, `${m.teamSize} vs ${m.teamSize}`, `${Math.round(m.duration / 60)} min`, { rookie: 'Rookie', pro: 'Pro', allstar: 'All-Star' }[m.difficulty]];
  if (m.gameMode === 'rumble' && m.items !== 'all') out.push(`${ITEMS[m.items].name} only`);
  if (!map.look || map.look.time === null) out.push({ sunset: 'Sunset', day: 'Day', night: 'Night', cycle: 'Day–night cycle' }[m.sky.timeOfDay]);
  if (!map.look && m.sky.weather !== 'clear') out.push({ cloudy: 'Cloudy', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snow' }[m.sky.weather]);
  for (const [k, d] of Object.entries(MUTATORS)) if (m.mutators[k] !== d.options[0][0]) out.push(`${d.label}: ${d.options.find((o) => o[0] === m.mutators[k])[1]}`);
  return out;
}
