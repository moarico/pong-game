// What every special mode builds on.
import { ARENA } from '../../config.js';

export const HZ = ARENA.halfZ;

export const GW = ARENA.goalHalfW;

export const GH = ARENA.goalH;

// goal the given team shoots at
export const attackZ = (team) => (team === 0 ? 1 : -1) * (HZ + 450);

export class NoRules {
  reset() {}
  preStep() {}
  preBall() {}
  onTouch() {}
  postStep() {}
}
