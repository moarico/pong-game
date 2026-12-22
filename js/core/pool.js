// Draws many copies of one shape in a single call.
import * as THREE from 'three';

// A growable set of copies of one mesh, refilled each frame or on demand, with an optional shadow twin.
export class Pool {
  constructor(gfx, geo, mat, depth, max = 64, { tint = false, skin = false, scene = null } = {}) {
    this.scene = scene || gfx.scene;
    this.gfx = gfx;
    this.geo = new THREE.InstancedBufferGeometry();
    for (const k in geo.attributes) this.geo.setAttribute(k, geo.attributes[k]);
    this.geo.setIndex(geo.index);
    this.tint = tint;
    this.skin = skin;
    this.mesh = null;
    this.mat = mat;
    this.depth = depth;
    this.n = 0;
    this.sn = 0;
    this.alloc(max);
  }

  alloc(max) {
    const old = this.mat4;
    this.max = max;
    this.mat4 = new Float32Array(this.skin ? 0 : max * 16);
    if (old) this.mat4.set(old);
    if (!this.skin) {
      this.im = new THREE.InstancedBufferAttribute(this.mat4, 16);
      this.im.setUsage(THREE.DynamicDrawUsage);
    }
    const mk = (name) => {
      const a = new Float32Array(max * 4);
      if (this[name]) a.set(this[name].array);
      this[name] = new THREE.InstancedBufferAttribute(a, 4);
      this[name].setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, this[name]);
    };
    if (this.tint) { mk('iA'); mk('iB'); }
    if (this.skin) mk('iS');
    const make = (mat, scene) => {
      if (!mat) return null;
      let m;
      if (this.skin) m = new THREE.Mesh(this.geo, mat);
      else {
        m = new THREE.InstancedMesh(this.geo, mat, 0);
        m.instanceMatrix = this.im;
      }
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      scene.add(m);
      return m;
    };
    if (this.mesh) this.scene.remove(this.mesh);
    if (this.twin) this.gfx.shadow.remove(this.twin);
    this.geo.dispose();
    this.mesh = make(this.mat, this.scene);
    if (this.depth) this.twin = make(this.depth, this.gfx.shadow);
  }

  begin() { this.n = 0; }

  add(m, a, b) {
    if (this.n >= this.max) this.alloc(this.max * 2);
    const i = this.n++;
    if (this.skin) {
      this.iS.array.set(m, i * 4);
      return i;
    }
    this.mat4.set(m.elements || m, i * 16);
    if (this.tint) {
      this.iA.array.set(a || WHITE, i * 4);
      this.iB.array.set(b || WHITE, i * 4);
    }
    return i;
  }

  end(shadow = true) {
    const up = (at, k) => { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * k); at.needsUpdate = true; };
    if (this.n) {
      if (!this.skin) up(this.im, 16);
      if (this.tint) { up(this.iA, 4); up(this.iB, 4); }
      if (this.skin) up(this.iS, 4);
    }
    this.show(shadow);
  }

  show(shadow = true) {
    if (this.skin) this.geo.instanceCount = this.n;
    if (this.mesh) {
      this.mesh.visible = this.n > 0;
      if (!this.skin) this.mesh.count = this.n;
    }
    if (this.twin) {
      this.twin.visible = shadow && this.n > 0;
      if (!this.skin) this.twin.count = this.n;
    }
  }
}

const WHITE = [0, 0, 0, 0];
