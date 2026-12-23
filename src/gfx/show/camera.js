// Where we watch the night show from.
import * as THREE from 'three';
import { T, TOP, smooth, easeOut } from './shared.js';

const _w = new THREE.Vector3();

export const camera = {
  updateCamera(t) {
    const cam = this.camera, p = cam.position, look = this.look;
    if (t < T.ride) {
      // high in the corner as the stands turn into a sea of phones
      const u = smooth(0, T.ride, t);
      p.set(-35 + 9 * u, 15 - 4 * u, -40 + 9 * u); look.set(12, 7.5, 18);
    } else if (t < 5.3) {
      // on the grass: they come straight at us and slide past
      const u = (t - T.ride) / 2.4;
      p.set(13.6 - 0.8 * u, 0.75 + 0.35 * u, 12.5 - 1.5 * u);
      look.copy(this.lead).setY(0.7).lerp(_w.set(0, 1.4, 0), 0.25 + 0.3 * u);
    } else if (t < T.up + 0.15) {
      const u = (t - 5.3) / (T.up - 5.3), a = -0.9 + 1.25 * u, r = 20.5 - 3.5 * u;
      p.set(Math.cos(a) * r, 2.2 + 4.2 * u, Math.sin(a) * r); look.set(0, 2.5, 0);
    } else if (t < 10.25) {
      // at the foot of the trophy, looking up after them
      const u = smooth(T.up, 10.1, t), a = 0.55;
      p.set(Math.cos(a) * 14.5, 1.1, Math.sin(a) * 14.5); look.set(0, 3.2, 0).lerp(_w.set(0, this.lead.y, 0), 0.72 * u);
    } else if (t > T.land - 0.6) {
      // on the grass as it comes in: it lands beside the trophy and slides up to us
      const u = smooth(T.land - 0.6, T.end, t);
      p.set(-1.2 + 1.6 * u, 0.62 + 0.25 * u, -20 + 2.7 * u);
      look.copy(this.lead).setY(this.lead.y + 0.6).lerp(_w.set(0.9, 2.1, -6), smooth(T.land - 0.1, T.land + 1.4, t) * 0.85);
    } else if (t > T.fall) {
      // falling with it, the lights of the stadium rushing up
      const u = (t - T.fall) / (T.land - T.fall), a = 0.95 - 1.1 * u, r = 5.6 - 1.4 * u;
      p.set(this.lead.x + Math.sin(a) * r, this.lead.y + 4.4, this.lead.z + Math.cos(a) * r);
      look.copy(this.lead).lerp(_w.set(0, 0, 0), 0.05);
    } else {
      // over the end stand: stadium below, city behind, pictures above
      const u = (t - 10.25) / 15.35, back = easeOut((t - T.boom) / 1.2) * 26;
      p.set(-46 + 82 * u, 74 - 8 * u, -212 - back); look.set(0, TOP * 0.74, 0);
    }
    this.shake = Math.max(0, this.shake - this.dt * 0.8);
    if (this.shake > 0) { const k = this.shake * this.shake * 1.6; p.x += (Math.random() - 0.5) * k; p.y += (Math.random() - 0.5) * k; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
  },
};
