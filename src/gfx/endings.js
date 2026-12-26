// The endings a match can finish with, and which one is next.
import { NightShow } from './show.js';
import { BigJump } from './show/jump.js';
import { LastHit } from './show/meteor.js';
import { Twister } from './show/twister.js';

export const ENDINGS = {
  night: { label: 'Night show', make: NightShow },
  jump: { label: 'Big jump', make: BigJump },
  meteor: { label: 'Last hit', make: LastHit },
  twister: { label: 'Twister', make: Twister },
};

// Random goes through all of them in a shuffled order before any comes round again. `bag` is
// kept in the player's settings, so this holds across visits too.
export function nextEnding(settings) {
  const pick = settings.ending, keys = Object.keys(ENDINGS);
  if (ENDINGS[pick]) return pick;
  const last = settings.lastEnding;
  let bag = (settings.endingBag || []).filter((k) => ENDINGS[k]);
  if (!bag.length) {
    bag = keys.slice();
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag[0] === last) bag.push(bag.shift());
  }
  settings.lastEnding = bag.shift(); settings.endingBag = bag;
  return settings.lastEnding;
}
