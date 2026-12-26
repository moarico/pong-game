// Ball cam: the view tilts up with a high ball, keeps the car on screen, and moves calmly.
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

// drives the camera through a scene and reports the fastest it turned, nodded and rolled (degrees a second)
function ride(seconds, step, { ballCam = true, Rig = CameraRig } = {}) {
  const cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.08, 7000), rig = new Rig(cam);
  rig.ballCam = ballCam; cam.userData.fov = 46; cam.fov = 46;
  const car = { onGround: true, groundNormal: UP.clone(), vel: new THREE.Vector3() }, at = new THREE.Vector3(0, 17, -2000), q = new THREE.Quaternion(), ball = new THREE.Vector3(0, 93, 500);
  const out = { yaw: 0, pitch: 0, roll: 0, zoom: 0, swing: 0 }, f = new THREE.Vector3(), last = new THREE.Vector3(), u = new THREE.Vector3(), lu = new THREE.Vector3();
  let lo = 9, hi = -9;
  for (let i = 0; i < seconds * 60; i++) {
    step(i / 60, { car, at, q, ball, rig });
    rig.update(1 / 60, car, at, q, ball);
    cam.updateMatrixWorld(); cam.getWorldDirection(f); u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (i > 1) {
      let dy = Math.atan2(f.x, f.z) - Math.atan2(last.x, last.z); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const dp = Math.asin(f.y) - Math.asin(last.y), k = 60 * 57.3;
      out.yaw = Math.max(out.yaw, Math.abs(dy) * k); out.pitch = Math.max(out.pitch, Math.abs(dp) * k); out.roll = Math.max(out.roll, u.angleTo(lu) * k); out.zoom = Math.max(out.zoom, Math.abs(cam.fov - 46));
    }
    lo = Math.min(lo, Math.asin(f.y)); hi = Math.max(hi, Math.asin(f.y));
    last.copy(f); lu.copy(u);
  }
  out.swing = (hi - lo) * 57.3;
  return out;
}
const SCENES = {
  bounce: [4, (t, s) => { s.ball.set(0, 93 + 420 * Math.abs(Math.sin(t * 3.2)), 300); }],
  overhead: [3, (t, s) => { s.ball.set(60, 700, -2000 + 1800 - t * 1700); }],
  highShot: [3, (t, s) => { s.ball.set(0, 93 + Math.max(0, 1700 * t - 420 * t * t), 0); }],
  flip: [2, (t, s) => { s.car.onGround = t < 0.2 || t > 1.1; s.car.vel.set(0, 0, 1500); s.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.car.onGround ? 0 : ((t - 0.2) / 0.9) * Math.PI * 2); s.at.z = -2000 + 1500 * t; }, { ballCam: false }],
  ramp: [2, (t, s) => { const k = t > 0.3 && t < 1.2; s.car.groundNormal.set(k ? 0.7 : 0, k ? 0.714 : 1, 0); }],
};
if (process.argv[2] === 'compare') { // against another version's cameraRig.js
  const { CameraRig: Old } = await import(process.argv[3]);
  for (const [n, [t, f, o = {}]] of Object.entries(SCENES)) for (const [w, Rig] of [['old', Old], ['new', CameraRig]]) { const r = ride(t, f, { ...o, Rig }); console.log(n.padEnd(9), w, Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(0)}`).join('  ')); }
  process.exit();
}
test('bouncing balls do not bob the view', () => { const r = ride(...SCENES.bounce); assert.ok(r.swing < 5 && r.pitch < 25, JSON.stringify(r)); });
test('a ball flying overhead turns the view at a calm, even speed', () => { const r = ride(...SCENES.overhead); assert.ok(r.yaw < 200 && r.pitch < 65, JSON.stringify(r)); });
test('a flip in car cam and a ramp leave the view still', () => {
  const f = ride(SCENES.flip[0], SCENES.flip[1], SCENES.flip[2]), r = ride(...SCENES.ramp);
  assert.ok(f.yaw < 5 && f.pitch < 5, JSON.stringify(f)); assert.ok(r.roll < 5 && r.yaw < 5, JSON.stringify(r));
});
test('on a wall ball cam only leans, and the car stays in view', () => {
  for (const [bx, by, bz] of [[1000, 600, 2500], [0, 93, 0], [-3000, 1500, -100], [3500, 93, -3000], [4000, 300, 900]]) {
    const cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.08, 7000), rig = new CameraRig(cam), n = new THREE.Vector3(-1, 0, 0), q = new THREE.Quaternion();
    const car = { onGround: true, groundNormal: n, vel: new THREE.Vector3(0, 0, 1000) }, at = new THREE.Vector3(4075, 700, 0), b = new THREE.Vector3(bx, by, bz);
    cam.userData.fov = 46;
    for (let i = 0; i < 180; i++) rig.update(1 / 60, car, at, q, b);
    cam.updateMatrixWorld();
    const s = at.clone().multiplyScalar(S).project(cam), lean = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).angleTo(UP) * 57.3;
    assert.ok(Math.abs(s.x) < 0.75 && Math.abs(s.y) < 0.95 && s.z < 1, `car at ${s.x.toFixed(2)},${s.y.toFixed(2)} for ball ${bx},${by},${bz}`);
    assert.ok(lean < 35, `lean ${lean}`);
    assert.ok(rig.pos.distanceTo(at) > 150, `camera ${rig.pos.distanceTo(at)} from the car`);
  }
});
test('the zoom never changes, and shake is off unless asked for', () => {
  for (const s of Object.values(SCENES)) assert.equal(ride(...s).zoom, 0);
  const rig = new CameraRig(new THREE.PerspectiveCamera()); rig.addShake(1); assert.equal(rig.shake, 0); rig.shakes = true; rig.addShake(1); assert.ok(rig.shake > 0);
});
test('it still turns right round to a ball behind, in about a second', () => {
  const q = new THREE.Quaternion(), cam = new THREE.PerspectiveCamera(46, 16 / 9), rig = new CameraRig(cam), car = { onGround: true, groundNormal: UP, vel: new THREE.Vector3() }, at = new THREE.Vector3(0, 17, 0), b = new THREE.Vector3(0, 93, 2000);
  for (let i = 0; i < 30; i++) rig.update(1 / 60, car, at, q, b);
  b.z = -2000; for (let i = 0; i < 75; i++) rig.update(1 / 60, car, at, q, b);
  assert.ok(rig.look.z < -0.95, String(rig.look.z));
});

for (const [s, n, m] of results) console.log(s === 'ok' ? `  ok  ${n}` : `FAIL  ${n}: ${m}`);
if (results.some((r) => r[0] === 'FAIL')) process.exit(1);
