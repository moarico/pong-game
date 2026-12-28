// Every car is as wide as the box that hits the ball, stands on its own wheels and has clean panels
import { realCar, realGeometry } from '../src/gfx/car/geometry.js';
import { REAL } from '../src/gfx/car/real/index.js';
import { CAR } from '../src/config.js';

let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad = 1; };
for (const name of Object.keys(REAL)) {
  const car = realCar(name), g = realGeometry(name, 'body'), P = g.attributes.position, N = g.attributes.normal, M = g.attributes.aMat, I = g.index.array;
  const low = car.w[0][1] - car.w[0][3], top = car.roof[0];
  let half = 0;
  for (let i = 0; i < P.count; i++) if (P.getY(i) < low + (top - low) * 0.5) half = Math.max(half, Math.abs(P.getX(i))); // below the mirrors
  const w = half * CAR.drawScale;
  ok(w > CAR.hitboxHalf.x * 0.97 && w < CAR.hitboxHalf.x * 1.2, `${name}: ${Math.round(w * 2)} wide, its box is ${CAR.hitboxHalf.x * 2}`);
  ok(car.w.every(([x]) => x < half && x > half * 0.7), `${name}: wheels sit under the body`);
  let all = 0, smear = 0;
  for (let t = 0; t < I.length; t += 3) {
    if (M.getX(I[t]) !== 0) continue; // paint
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]], u = [0, 1, 2].map((k) => P.array[b * 3 + k] - P.array[a * 3 + k]), v = [0, 1, 2].map((k) => P.array[c * 3 + k] - P.array[a * 3 + k]);
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), s = [a, b, c].map((i) => M.getY(i));
    all += area; if (Math.max(...s) - Math.min(...s) > 115) smear += area;
  }
  ok(smear / all < 0.02, `${name}: no dark smears on the paint`);
  let n = 1; for (let i = 0; i < N.count; i++) n = Math.min(n, Math.hypot(N.getX(i), N.getY(i), N.getZ(i)));
  ok(n > 0.98, `${name}: surface directions are sound`);
}
process.exitCode = bad;
