// How a car grips and steers. Four tyres each push on the car, using the values measured from
// Rocket League by the RocketSim project (github.com/ZealanL/RocketSim, MIT; see CREDITS.md).
// Nothing here turns the car directly: the front tyres point somewhere, and grip does the rest.

// piecewise linear lookup: [[input, output], ...]
export function curve(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1], [x1, y1] = table[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
}

const STEER = [[0, 0.53356], [500, 0.3193], [1000, 0.18203], [1500, 0.1057], [1750, 0.08507], [3000, 0.03454]]; // front wheel angle by speed
const STEER_SLIDE = [[0, 0.39235], [2500, 0.1261]]; // the same while power sliding
const DRIVE = [[0, 1], [1400, 0.1], [1410, 0]]; // engine power left at a speed
const LOOSE = [[0, 0.1], [0.7075, 0.5], [1, 1]]; // grip while coasting, by how level the surface is
const SLIDE_RISE = 5, SLIDE_FALL = 2; // power slide builds quickly and wears off slowly
const ENGINE = 1600, BRAKE = 3500, COAST = 0.15;

// Rocket League's standard car (uu, mass divided out). The drawn cars are bigger, but these
// distances are what decide how it turns, so they stay as they are in the real game.
const YAW_INERTIA = (120.507 ** 2 + 86.6994 ** 2) / 12, ROLL_INERTIA = (86.6994 ** 2 + 38.6591 ** 2) / 12;
const WHEELS = [[25.9, 51.25], [-25.9, 51.25], [29.5, -33.75], [-29.5, -33.75]].map(([right, front]) => ({
  right, front, steers: front > 0,
  bite: 0.1 / (1 + (17 * 17) / ROLL_INERTIA + (front * front) / YAW_INERTIA), // share of the sideways speed a tyre stops per step
}));

export function updateSlide(car, dt) {
  const d = car.input.powerslide ? SLIDE_RISE : -SLIDE_FALL;
  car.slide = Math.min(1, Math.max(0, car.slide + d * dt));
}

export function steerAngle(speed, slide) {
  const s = Math.abs(speed), a = curve(STEER, s);
  return a + (curve(STEER_SLIDE, s) - a) * slide;
}

// vf, vr: speed forward and to the right; w: turn rate (positive = left); ny: how level the surface is.
// Returns the change this step in out.f, out.r and out.w.
export function tireForces(car, vf, vr, w, throttle, ny, dt, out) {
  const step = dt * 120, slide = car.slide, held = car.input.powerslide, speed = Math.abs(vf);
  let engine = throttle, brake = 0;
  if (!held) {
    if (throttle === 0) brake = speed < 25 ? 1 : COAST;
    else if (speed > 25 && throttle * vf < 0) { brake = 1; engine = 0; }
  }
  engine *= (ENGINE / 4) * curve(DRIVE, speed) * dt;
  brake *= (BRAKE / 4) * dt;
  const angle = steerAngle(vf, slide) * car.input.steer;
  const loose = throttle === 0 ? curve(LOOSE, ny) : 1;
  let f = 0, r = 0, turn = 0;
  for (const q of WHEELS) {
    const c = q.steers ? Math.cos(angle) : 1, s = q.steers ? Math.sin(angle) : 0;
    const pf = vf + w * q.right, pr = vr - w * q.front; // ground speed under this tyre
    const along = pf * c + pr * s, across = pr * c - pf * s;
    const slip = Math.abs(across) > 5 ? Math.abs(across) / (Math.abs(along) + Math.abs(across)) : 0;
    const grip = (1 - 0.8 * slip) * (1 - 0.9 * slide) * loose; // the more it slides, the less it holds
    const roll = slide > 0 ? 1 + (0.5 + 0.4 * slip - 1) * slide : 1;
    const side = -across * q.bite * step * grip;
    const push = (engine + Math.max(-brake, Math.min(brake, -along * 0.316 * step))) * roll * loose;
    const df = push * c - side * s, dr = push * s + side * c;
    f += df; r += dr;
    turn += (df * q.right - dr * q.front) / YAW_INERTIA;
  }
  out.f = f; out.r = r; out.w = turn;
  return out;
}
