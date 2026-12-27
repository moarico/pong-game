// The opening of a match: the sky tears open, the bus bursts through and flies past the camera, then the island comes into view.
import * as THREE from 'three';
import { A } from '../core/assets.js';
import { custom } from '../core/materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const START = -72, END = 8.6;

export class Intro {
  constructor(M) {
    this.M = M; this.t = 0; this.done = false; this.on = true; const B = M.bus;
    this.root = document.getElementById('cine'); this.hud = document.getElementById('hud');
    this.root.querySelector('small').textContent = `${M.total} drop in. One walks out.`;
    this.root.className = 'on'; this.hud.classList.add('cine');
    this.mat = custom('varying vec2 vU; varying vec3 vW; void main() { vU = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', `
      varying vec2 vU; varying vec3 vW; uniform sampler2D uNoise; uniform float uO, uF;
      void main() { float r = length(vU), a = atan(vU.y, vU.x), R = max(uO, .001); float n = texture2D(uNoise, vec2(a * .16 + r * .5 - uTime * .10, r * .35 + uTime * .22)).r, m = texture2D(uNoise, vU * .7 + uTime * .13).g; float edge = R * (.86 + (n - .5) * .34 + (m - .5) * .12);
        float in_ = smoothstep(edge, edge - .10, r); float sw = texture2D(uNoise, vec2(a * .3183 + log(r + .02) * .45 - uTime * .35, log(r + .02) * .3 + uTime * .9)).g; vec3 deep = mix(vec3(.03, .01, .12), vec3(.35, .10, 1.5), smoothstep(.35, .75, sw)) + vec3(.5, 1.6, 3.6) * smoothstep(.62, .85, sw) + vec3(3., 3.6, 5.) * smoothstep(.42 * R, 0., r) * (.35 + uF * 3.);
        float rim = exp(-abs(r - edge) * 26.) * (1.6 + 3. * n) + exp(-abs(r - edge) * 7.) * .5; float bolt = smoothstep(.022, .0, abs(fract(a * 1.43 + n * .8 + uTime * .7) - .5)) * smoothstep(edge * .9, edge, r) * smoothstep(1., edge, r) * 3.;
        float al = max(in_ * .96, clamp(rim * .6 + bolt, 0., 1.)) * smoothstep(1., .92, r) * smoothstep(0., .06, uO); vec3 c = deep * in_ + (vec3(.55, .9, 3.4) * rim + vec3(1.6, 2.2, 5.) * bolt) * (1. + uF); gl_FragColor = vec4(tone(c), al); }`, { uNoise: { value: A.tex.noise }, uO: { value: 0 }, uF: { value: 0 } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.disc.scale.setScalar(36); this.disc.position.set(B.x0, B.y + 7, B.z0); this.disc.rotation.y = B.yaw; this.disc.frustumCulled = false;
    this.disc.updateMatrixWorld(true); this.disc.renderOrder = -4;
    M.gfx.over.add(this.disc);
    M.app.audio.play_music('drop', 0.6);
    M.app.audio.play('thunder', null, 0.9);
  }

  // a point beside the bus's path: along, to the right, up
  at(d, s, u) { const B = this.M.bus; return V(B.x0 + B.dx * d - B.dz * s, B.y + u, B.z0 + B.dz * d + B.dx * s); }

  update(dt) {
    const M = this.M, B = M.bus, fx = M.fx; this.t += dt; const t = this.t;
    const open = t < 2 ? ease(t / 1.5) * 0.8 + (t > 1.5 ? (t - 1.5) * 0.3 : 0) : Math.max(0, 0.95 - ease((t - 4.6) / 2.2));
    this.mat.uniforms.uO.value = open * (1 + Math.sin(t * 21) * 0.012); this.mat.uniforms.uF.value = Math.max(0, 1 - Math.abs(t - 2.05) * 2.2);
    if (t < 2 && Math.random() < dt * 5) { const a = Math.random() * 6.28, r = 33 * open, p = this.at(0, Math.cos(a) * r, 7 + Math.sin(a) * r); fx.burst(p, 8, { v: 14, life: 0.7, size: 0.12, sh: 0, c: [2, 4, 9], g: 0, drag: 2 }); }
    if (!this.hit && B.d > -8) {
      this.hit = true; M.camS.shake = 1.6; const p = this.at(4, 0, 1.5);
      M.app.audio.play('explode', null, 0.6, 0.75); M.app.audio.play('thunder', null, 1); M.app.audio.play('whoosh', null, 1, 0.7);
      fx.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.6, size: 6, grow: 70, sh: 3, c: [1.2, 2, 5], a: 0.9 });
      fx.burst(p, 60, { v: 30, life: 1.1, size: 0.14, sh: 0, c: [2.2, 4, 9], g: 0, drag: 1.6 });
    }
    if (!this.horn && t > 3.1) { this.horn = true; M.app.audio.play('horn', null, 0.7); }
    if (!this.title && t > 3.75) { this.title = true; this.root.classList.add('t'); }
    if (this.on && t > END - 1.1) { this.on = false; this.root.className = 't'; }
    if (!this.on && t > END - 0.35) this.hud.classList.remove('cine'); // the bars leave before the map and health come in
    if (t > END + 1) this.stop();
  }

  // replaces the usual view, easing into it at the end
  camera(cam) {
    const t = this.t, M = this.M, B = M.bus; if (t > END) return;
    let p, q, fov, w = 1;
    if (t < 3.72) { const k = t / 3.72; p = this.at(46 - k * 3, 9.5 - k * 1.5, -6 + k * 2.6); const f = ease((B.d - 6) / 40); q = this.at(Math.min(Math.max(B.d, 0), 60) , -1.5, 6.5 - f * 3); fov = 56 + ease(t / 2) * 6; }
    else if (t < 6.35) { const k = (t - 3.72) / 2.63; p = this.at(B.d + 15 - k * 5, -12.5 + k * 3, -1.8 + k * 3.6); q = this.at(B.d + 0.5, 0, 3.4); fov = 54; }
    else { const k = (t - 6.35) / (END - 6.35), e = ease(k); p = this.at(B.d - 16 - e * 8, 17 * (1 - e), 11 - e * 7); q = this.at(B.d + 30, 0, -4); fov = 58; w = 1 - ease((k - 0.45) / 0.55); }
    const s = M.camS.shake ** 2 * 0.05; p.x += Math.sin(t * 61) * s * 4; p.y += Math.sin(t * 47) * s * 4;
    const m = new THREE.Matrix4().lookAt(p, q, V(0, 1, 0)), r = new THREE.Quaternion().setFromRotationMatrix(m);
    cam.position.lerp(p, w); cam.quaternion.slerp(r, w); cam.fov += (fov - cam.fov) * w; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  stop() { if (this.done) return; this.done = true; this.root.className = ''; this.hud.classList.remove('cine'); this.disc.parent?.remove(this.disc); this.disc.geometry.dispose(); this.M.intro = null; }
}
