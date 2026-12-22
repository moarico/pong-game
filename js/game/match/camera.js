// The third-person camera.
import { CAMERA } from '../../config.js';
import { LOBBY } from '../match.js';
import { wrapAngle, clamp } from '../../core/util.js';
import { V } from './drawing.js';

export const CameraWork = {
  // third-person camera with a wall check, recoil and shake
  camera(dt) { this.view(dt); this.intro?.camera(this.cam); },

  view(dt) {
    if (this.phase === 'lobby') {
      const cam = this.cam, a = this.me, w = LOBBY.yaw, side = this.app.lobbyShift ?? 0.55, d = 4.1, t = performance.now() / 1000;
      this.cs = this.cs === undefined ? side : this.cs + (side - this.cs) * Math.min(1, dt * 6);
      cam.position.set(a.pos.x + Math.sin(w) * d + Math.cos(w) * this.cs, a.pos.y + 1.25 + Math.sin(t * 0.5) * 0.02, a.pos.z + Math.cos(w) * d - Math.sin(w) * this.cs);
      cam.rotation.set(0.0, w + Math.sin(t * 0.3) * 0.008, 0, 'YXZ');
      if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
      this.camS.fov = 40; this.camS.dist = 4;
      return;
    }
    const c = this.camS, a = this.over && this.watch && this.watch.alive && this.over.t > 2.5 ? this.watch : this.me, cam = this.cam, d = a.def, k = 1 - Math.exp(-dt * 15), aim = a === this.me && a.aiming;
    if (this.over) this.over.t += dt;
    c.shake = Math.max(0, c.shake - dt * 2.4);
    if (a !== this.me) { c.yaw = wrapAngle(c.yaw + wrapAngle(a.yaw - c.yaw) * Math.min(1, dt * 4)); c.pitch += (-0.12 - c.pitch) * Math.min(1, dt * 2); }
    if (this.over?.win) { c.yaw += dt * 0.35; c.pitch += (-0.05 - c.pitch) * dt; }
    let back = CAMERA.back, right = CAMERA.right, up = CAMERA.up, fov = 52;
    if (a.mode === 'bus') { back = 24; right = 0; up = 1; fov = 58; } else if (a.mode === 'dive') { back = 5.2; right = 0; up = 1; fov = 64 + Math.min(14, Math.max(0, -a.vel.y - 40) * 0.6); } else if (a.mode === 'glide') { back = 9.4; right = 0; up = 2.6; fov = 60; } else if (a.mode === 'car') { back = (a.car.kind === 'speedboat' ? 9 : 7.2) + (a.car.boosting ? 1.1 : 0); right = 0; up = 1.4; fov = 54 + Math.abs(a.car.sp) * 0.34 + (a.car.boosting ? 7 : 0); if (a.car.boosting) c.shake = Math.max(c.shake, 0.32); } else if (aim) { back = CAMERA.aimBack / (1 + (d.zoom - 1) * 0.35); right = CAMERA.aimRight; up = 0.2; fov = 52 / d.zoom; } else if (a.sprinting) fov = 55;
    if (this.over?.win) { back = 4.6; right = 0; }
    const scope = aim && d.scope && a.equipT <= 0 ? 1 : 0;
    c.scope += (scope - c.scope) * (1 - Math.exp(-dt * 16));
    if (c.scope > 0.6 && scope) fov = 52 / d.zoom;
    c.back += (back - c.back) * k; c.right += (right - c.right) * k; c.up = (c.up ?? up) + (up - (c.up ?? up)) * k; c.fov += (fov - c.fov) * (1 - Math.exp(-dt * 16));
    // recoil: fast up, slow settle
    const q = 1 - Math.exp(-dt * 26), ry = c.ky * q, rx = c.kx * q; c.ky -= ry; c.kx -= rx; c.pitch = clamp(c.pitch + ry * 0.75, -1.45, 1.4); c.yaw = wrapAngle(c.yaw + rx * 0.75);
    const p = a.pos, ey = (a.mode === 'bus' ? p.y + 2 : a.mode === 'car' ? p.y + 1.3 : a.eyeY());
    c.y = c.y === null || Math.abs(ey - c.y) > 3 || a.mode !== 'ground' ? ey : c.y + (ey - c.y) * (1 - Math.exp(-dt * 17));
    const s = c.shake * c.shake * 0.035, sx = Math.sin(this.time * 61) * s, sy = Math.sin(this.time * 47 + 1) * s;
    cam.rotation.set(c.pitch + sy, c.yaw + sx, sx * 0.5, 'YXZ');
    const f = V(), r = V(1, 0, 0); r.set(1, 0, 0).applyEuler(cam.rotation); f.set(0, 0, 1).applyEuler(cam.rotation);
    c.dip = Math.max(0, (c.dip || 0) - dt * 3.2);
    const o = V().set(p.x, c.y + c.up - Math.sin(Math.min(1, c.dip) * Math.PI) * 0.22, p.z), W = this.world, ig = (x) => (a.car && x.owner === a.car) || (x.owner?.type === 'tree' && x.owner.mat === 'wood') || x.owner?.v === 'rail';
    const clear = (from, dir, len, pad) => { if (len < 0.01) return 0; const h = W.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, len + pad, ig); return h ? Math.max(0, h.t - pad) : len; };
    if (a.mode !== 'bus') {
      // look over whichever shoulder has room; right against a trunk or an unbroken window the camera stays on this side of it
      const O = V().copy(o), tree = (x) => !(x.owner?.type === 'tree' && x.owner.mat === 'wood');
      const reach = (q) => { const g = V().copy(O).addScaledVector(r, q); let b = Math.min(clear(g, f, c.back, 0.25), clear(V().copy(g).addScaledVector(r, 0.15), f, c.back, 0.2)); const h = W.raycast(g.x, g.y, g.z, f.x, f.y, f.z, b + 0.3, tree); if (h && b - h.t < 1.3) b = Math.max(0, h.t - 0.3); if (a.mode === 'ground') { const w = this.pane(g, f, b); if (w) b = Math.max(0, w - 0.25); } return b; };
      let want = clear(o, r, c.right, 0.22), top = reach(want);
      if (top < Math.min(c.back, 1.7) && a.mode === 'ground' && !aim) for (const q of [0.3, 0, -0.45]) { const s = q < 0 ? -clear(o, V().copy(r).negate(), -q, 0.22) : Math.min(q, want), b = reach(s); if (b > top + 0.35) { top = b; want = s; } }
      c.side = c.side === undefined || a.mode !== 'ground' ? want : c.side + (want - c.side) * (1 - Math.exp(-dt * 12)); const rr = Math.min(c.side, clear(O, r, Math.max(0, c.side), 0.22) || c.side);
      o.addScaledVector(r, rr);
      let b = reach(rr);
      c.b = c.b === undefined || b < c.b ? b : c.b + (b - c.b) * (1 - Math.exp(-dt * 7)); b = Math.min(b, c.b);
      if (scope && c.scope > 0.6) b = 0;
      o.addScaledVector(f, b);
      if (a.mode === 'ground' && c.scope < 0.6) { // squeezed against a wall: rise over the shoulder and keep clear of curtains and frames
        if (b < 1 && !aim) o.y += clear(o, V(0, 1, 0).set(0, 1, 0), (1 - b) * 0.3, 0.2);
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = W.raycast(o.x, o.y, o.z, x, 0, z, 0.34, ig); if (h && h.t < 0.34) { o.x -= x * (0.34 - h.t); o.z -= z * (0.34 - h.t); } }
      }
      c.dist = b;
    } else { o.addScaledVector(f, c.back); c.dist = 9; }
    cam.position.copy(o);
    const lo = this.land.heightAt(o.x, o.z) + 0.25;
    if (cam.position.y < lo) cam.position.y = lo;
    if (cam.position.y < 0.3 && lo < 0.3) cam.position.y = 0.3;
    if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const A2 = this.app.audio.ear; A2.x = cam.position.x; A2.y = cam.position.y; A2.z = cam.position.z; A2.yaw = c.yaw;
  },

  shake(k) { this.camS.shake = Math.min(1.2, this.camS.shake + k); },
};
