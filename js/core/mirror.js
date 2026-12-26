// Planar reflection: draws the island again from below the water line into a smaller picture, which the sea then shows.
import * as THREE from 'three';
import { G } from './materials.js';

export class Mirror {
  constructor() {
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = true;
    this.level = 0; // 0 off, 1 third size, 2 half size
    this.k = 0;
    this.f = new THREE.Vector3(); this.u = new THREE.Vector3(); this.plane = new THREE.Plane(); this.v4 = new THREE.Vector4(); this.q = new THREE.Vector4();
  }

  resize(w, h) {
    this.rt?.dispose(); this.rt = null;
    G.uRF.value = null; G.uRK.value = this.k = 0;
    if (!this.level) return;
    const d = this.level > 1 ? 2 : 3;
    this.rt = new THREE.WebGLRenderTarget(Math.round(w / d), Math.round(h / d), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    G.uRF.value = this.rt.texture;
  }

  // on: whether any water is in view. Fades in and out so it never pops.
  render(r, scene, main, on) {
    if (!this.rt) return;
    this.k += ((on && main.position.y > 0.25 ? 1 : 0) - this.k) * 0.12;
    if (this.k < 0.02) { this.k = 0; G.uRK.value = 0; return; }
    G.uRK.value = this.k;
    const c = this.cam, e = main.matrixWorld.elements, p = main.position;
    c.position.set(p.x, -p.y, p.z);
    c.up.set(e[4], -e[5], e[6]);
    c.lookAt(this.f.set(p.x - e[8], -p.y + e[9], p.z - e[10]));
    c.updateMatrixWorld();
    c.projectionMatrix.copy(main.projectionMatrix);
    G.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // tilt the near plane onto the water, so nothing under the surface gets in the way
    const P = this.plane.setComponents(0, 1, 0, 0.06).applyMatrix4(c.matrixWorldInverse), v = this.v4.set(P.normal.x, P.normal.y, P.normal.z, P.constant), M = c.projectionMatrix.elements, q = this.q;
    q.set((Math.sign(v.x) + M[8]) / M[0], (Math.sign(v.y) + M[9]) / M[5], -1, (1 + M[10]) / M[14]);
    v.multiplyScalar(2 / v.dot(q));
    M[2] = v.x; M[6] = v.y; M[10] = v.z + 1; M[14] = v.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, c);
  }
}
