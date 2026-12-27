// The coach: turns what really happened in a match into three things to work on and a drill.
import { cleanMatch, line, MATCH_SHAPE } from './ideas.js';

export const coachPrompt = (r) => `You coach a player of a car football video game (like Rocket League, controller in hand). Here is their match, measured by the game: ${JSON.stringify(r)}
"stats" are for this player; "score" is from their side. ownHalf, goalSideOfBall and similar are shares of playing time. Controls: RT drive, LT brake, A jump (twice to flip), B boost, X powerslide, Y ball cam, stick to steer.
Say what mattered most, using their real numbers but only where a number helps. Be honest, kind and concrete: tell them what to DO next game. Write simple English for a young player. No slogans, no emoji. If very little time was played, say so and keep the advice basic.
Then design one short drill match (duration 60 or 180) that trains the biggest weakness.
Reply with only one JSON object: {"verdict": one sentence, up to 24 words, "good": what they did well, up to 18 words, "tips": [3 strings, up to 22 words each, most important first], "drill": ${MATCH_SHAPE}}`;

export function cleanReport(a) {
  if (!a || typeof a !== 'object') return null;
  const tips = (Array.isArray(a.tips) ? a.tips : []).filter((t) => typeof t === 'string').slice(0, 3).map((t) => line(t, 190));
  if (!tips.length) return null;
  return { verdict: line(a.verdict, 200), good: line(a.good, 160), tips, drill: a.drill ? cleanMatch(a.drill) : null };
}
