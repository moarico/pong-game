// Game-mode rules that plug into World.step: Heatseeker and Rumble (power-ups).
import { Heatseeker } from './modes/heatseeker.js';
import { Rumble } from './modes/rumble.js';
import { SpikeRush } from './modes/spikeRush.js';
export { Heatseeker } from './modes/heatseeker.js';
export { ITEMS, ITEM_KEYS, Rumble } from './modes/rumble.js';
export { SpikeRush } from './modes/spikeRush.js';

export function createMode(world, name, pool) {
  if (name === 'spikerush') return new SpikeRush(world);
  if (name === 'heatseeker') return new Heatseeker(world);
  if (name === 'rumble') return new Rumble(world, pool);
  return null;
}
