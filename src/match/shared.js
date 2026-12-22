// Small things several parts of a match use.

export const BOT_NAMES = ['Atlas', 'Blitz', 'Comet', 'Dash', 'Echo', 'Flare', 'Ghost', 'Havoc', 'Jinx', 'Nova', 'Rex', 'Zippy', 'Vortex', 'Turbo'];

export const REPLAY_SECONDS = 6;

export const SNAP_HZ = 60;

export const QUICK_CHAT = ['Nice shot!', 'I got it!', 'What a save!', 'Sorry!']; // d-pad up, left, right, down

export const BOT_CHAT = {
  goal: ['Calculated.', 'Siiiick!', 'Boom!', 'Thanks!', 'What a play!'], mateGoal: ['Nice shot!', 'Great pass!', 'What a play!', 'Wow!'],
  conceded: ['Noooo!', 'Close one...', 'My fault.', 'Okay.', 'Whoops...'], save: ['What a save!', 'Wow!', 'No way!'], end: ['Good game!', 'gg', 'That was fun!', 'Rematch!'], start: ['Good luck!', 'Have fun!', 'Glhf'],
};

export const BALL_COL = [[0.1, 0.42, 1.7], [1.7, 0.46, 0.05]], NEUTRAL = [0.55, 0.75, 1.0];

export const kph = (uu) => Math.round(uu * 0.036);

export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const SPIKE_ITEM = { spikeball: { name: 'Drop ball', icon: '📌' } };

// which button uses a power-up for this device
export function itemKey(device) {
  if (!device || device.type === 'any') return 'RB / F';
  if (device.type === 'pad') return 'RB';
  return device.layout === 'p2' ? 'H' : 'F';
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
