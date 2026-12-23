// The places you can play. `look` fixes the light and weather where the map needs its own;
// null means the player's Time of day and Weather settings are used.
export const FLOOR = { GRASS: 0, WOOD: 1, NEON: 2, SAND: 3, ICE: 4 };

export const MAPS = {
  stadium: { label: 'City Stadium', blurb: 'The big one by the bay: real grass, open sky.', floor: FLOOR.GRASS, look: null },
  hoops: { label: 'Basketball Court', blurb: 'Indoors on hardwood. In Soccar and Rumble you score through the hoop.', floor: FLOOR.WOOD, look: { time: 'indoor', weather: 'clear' } },
  neon: { label: 'Neon City', blurb: 'Black glass and glowing lines under a giant neon sun.', floor: FLOOR.NEON, look: { time: 'neon', weather: 'clear' } },
  mars: { label: 'Red Planet', blurb: 'A stadium on Mars, with dunes and mesas all around.', floor: FLOOR.SAND, look: { time: 'mars', weather: 'clear' } },
  frost: { label: 'Frozen Rink', blurb: 'Ice under the wheels and snow in the air. The cars still grip.', floor: FLOOR.ICE, look: { time: null, weather: 'snow' } },
};

let last = null;
// turns a menu choice into a map; "random" never picks the same one twice in a row
export function pickMap(choice) {
  if (choice !== 'random') return (last = MAPS[choice] ? choice : 'stadium');
  const pool = Object.keys(MAPS).filter((k) => k !== last);
  return (last = pool[Math.floor(Math.random() * pool.length)]);
}
