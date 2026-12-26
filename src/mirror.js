import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Planar reflection: the world drawn a second time, small, from where your eye
// would be if you stood under the water looking up. Pools, wet flagstones, the
// flooded nave and the bay all read this one picture, bent by their ripples. Its
// mipmaps are the blur: a still pool reads the sharp level, damp stone a soft one.
// ---------------------------------------------------------------------------

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Mirror {
  constructor(renderer, shared) {
    this.renderer = renderer;
    this.shared = shared;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.enable(1);
    this.target = null;
    this.plane = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.f = new THREE.Vector3();
    this.hidden = [];
  }

  setSize(w, h) {
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (this.target && this.target.width === w && this.target.height === h) return;
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }

  off() {
    this.shared.uMirrorP.value.y = 0;
    this.shared.uMirror.value = null;
  }

  // y: height of the water. hide: what must not appear (the water itself, rain).
  render(scene, camera, y, hide) {
    const r = this.renderer;
    const s = this.shared;
    const cam = this.cam;
    // While it is being drawn nothing may read it.
    this.off();
    const p = camera.position;
    if (p.y <= y + 0.02) return;
    camera.getWorldDirection(this.f);
    cam.position.set(p.x, 2 * y - p.y, p.z);
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    // Reflected across the water "up" points down; rolled half a turn the picture is
    // upright again (a roll changes nothing: the lookup goes through the same matrix).
    cam.up.x *= -1;
    cam.up.z *= -1;
    cam.lookAt(p.x + this.f.x, 2 * y - p.y - this.f.y, p.z + this.f.z);
    cam.near = camera.near;
    cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    s.uMirrorMat.value.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Tilt the near plane onto the water, so nothing beneath it is drawn (Lengyel).
    const pl = this.plane.set(0, 1, 0, -(y - 0.02));
    const v = pl.applyMatrix4(new THREE.Matrix4().copy(cam.matrixWorld).transpose());
    const P = cam.projectionMatrix.elements;
    this.q.set((Math.sign(v.x) + P[8]) / P[0], (Math.sign(v.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    v.multiplyScalar(2 / v.dot(this.q));
    P[2] = v.x;
    P[6] = v.y;
    P[10] = v.z + 1;
    P[14] = v.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    this.hidden.length = 0;
    for (const o of hide) {
      if (o && o.visible) {
        o.visible = false;
        this.hidden.push(o);
      }
    }
    s.uInMirror.value = this.scale || 1;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    r.render(scene, cam);
    r.setRenderTarget(prev);
    s.uInMirror.value = 0;
    for (const o of this.hidden) o.visible = true;
    s.uMirror.value = this.target.texture;
    s.uMirrorP.value.set(y, 1, Math.log2(Math.max(this.target.width, this.target.height)) - 3, 0);
  }
}
