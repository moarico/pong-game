// Timing, measurements (metres) and easing shared by the parts of the night show.
export const T = {
  out: 0.95, // the last lamp dies
  phones: 1.15, // the crowd holds up its phones
  ride: 2.9, // the winners drive in
  rise: 5.0, // the trophy comes out of the pitch
  up: 8.7, // they leave the ground
  pop: 11.4, // and burst into sparks
  galaxy: 11.5,
  car: 13.0,
  score: 16.6,
  gather: 19.7,
  boom: 21.0,
  fall: 22.1, // the car drops out of the firework
  land: 25.2,
  end: 28.6,
};
export const RING = 9; // radius the cars drift at
export const FIRE = 7.3; // radius of the ring of fire
export const TOP = 118; // height the drone pictures hang at
export const BAR = 1.16; // one bar of the drums, seconds

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
