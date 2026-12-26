// Ball cam: the view tilts up with a high ball and keeps the car on screen.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CameraRig } from '../src/gfx/cameraRig.js';
import { S } from '../src/config.js';

const results = [];
function test(name, fn) { try { fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message]); } }
const UP = new THREE.Vector3(0, 1, 0);

// settles the camera on a ball `far` uu ahead and `high` uu up; screen heights run -1 (bottom) to 1 (top)
function view(far, high, { aspect = 16 / 9, hfov = 90, carY = 17, seconds = 2, rig } = {}) {
  const cam = rig ? rig.camera : new THREE.PerspectiveCamera(60, aspect, 0.08, 7000);
  rig = rig || new CameraRig(cam);
  const car = { onGround: carY < 20, groundNormal: UP.clone(), vel: new THREE.Vector3() };
  const at = new THREE.Vector3(0, carY, -2000), q = new THREE.Quaternion(), ball = new THREE.Vector3(0, high, -2000 + far);
  for (let i = 0; i < seconds * 60; i++) {
    cam.userData.fov = Math.min(78, Math.max(36, (2 * Math.atan(Math.tan((hfov * Math.PI) / 360) / aspect) * 180) / Math.PI)); // as the renderer does
    rig.update(1 / 60, car, at, q, ball);
  }
  cam.updateMatrixWorld();
  const y = (p) => p.clone().multiplyScalar(S).project(cam).y;
  return { rig, ball: y(ball), car: y(at), roof: y(at.clone().setY(at.y + 45)), tilt: THREE.MathUtils.radToDeg(Math.asin(rig.look.y)), camY: rig.pos.y };
}
if (process.argv[2] === 'table') {
  for (const aspect of [16 / 9, 32 / 9]) for (const [f, h] of [[2500, 93], [2500, 600], [2500, 1200], [2500, 1900], [1200, 600], [1200, 1200], [1200, 1900], [500, 500], [500, 1200], [300, 1700]]) { const v = view(f, h, { aspect }); console.log(aspect.toFixed(1), `far ${f} high ${h}`.padEnd(22), 'ball', v.ball.toFixed(2), 'car', v.car.toFixed(2), 'tilt', v.tilt.toFixed(0), 'camY', v.camY.toFixed(0)); }
  process.exit();
}

test('the view tilts further up the higher the ball is', () => {
  const t = [93, 400, 800, 1200].map((h) => view(2500, h).tilt);
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1] + 3, t.map(Math.round).join());
});
test('a high ball stays on screen together with the whole car, full and split screen', () => {
  for (const aspect of [16 / 9, 32 / 9, 8 / 9]) for (const [f, h] of [[4000, 1900], [2500, 1200], [1800, 900], [1200, 600]]) {
    const v = view(f, h, { aspect });
    assert.ok(v.ball < 0.95 && v.ball > -0.2, `ball ${v.ball.toFixed(2)} at ${f},${h} aspect ${aspect.toFixed(1)}`);
    assert.ok(v.car > -0.95 && v.roof < v.ball, `car ${v.car.toFixed(2)} at ${f},${h} aspect ${aspect.toFixed(1)}`);
  }
});
test('the car never leaves the screen, even with the ball overhead or while flying', () => {
  for (const carY of [17, 500, 1000]) for (const [f, h] of [[300, 1700], [50, 1900], [800, 1900], [2000, 93]]) { const v = view(f, h, { carY }); assert.ok(Math.abs(v.car) < 1, `car ${v.car.toFixed(2)} at ${f},${h} from ${carY}`); }
});
test('a ball on the ground looks as it did before', () => { const v = view(2500, 93); assert.ok(Math.abs(v.tilt + 8) < 1.5 && v.camY > 130, `${v.tilt} ${v.camY}`); });
test('it comes back down with the ball, without a jump', () => {
  const a = view(2000, 1500), b = view(2000, 93, { rig: a.rig, seconds: 1 / 60 });
  assert.ok(Math.abs(b.tilt - a.tilt) < 8, `${a.tilt} to ${b.tilt}`);
  assert.ok(Math.abs(view(2000, 93, { rig: a.rig }).tilt - view(2000, 93).tilt) < 1);
});

for (const [s, n, m] of results) console.log(s === 'ok' ? `  ok  ${n}` : `FAIL  ${n}: ${m}`);
if (results.some((r) => r[0] === 'FAIL')) process.exit(1);
