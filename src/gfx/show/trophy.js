// The Arena Cup: a gold ball held by three twisting blades on a black plinth. It brings its
// own studio lighting, so it shines even with every lamp in the stadium off.
import * as THREE from 'three';

const VERT = `attribute float aPart; varying vec3 vP, vN, vW; varying float vPart;
void main() { vP = position; vPart = aPart; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */ `
precision highp float;
varying vec3 vP, vN, vW; varying float vPart;
uniform vec3 uTeam; uniform float uFire;
// soft boxes, a warm floor and a dark room
vec3 room(vec3 r) {
  float az = atan(r.z, r.x);
  vec3 c = mix(vec3(0.16, 0.1, 0.06), vec3(0.3, 0.27, 0.24), smoothstep(-0.2, 1.0, r.y));
  c += vec3(2.6, 2.5, 2.3) * smoothstep(0.55, 0.8, cos(az * 3.0 + 0.6)) * smoothstep(0.02, 0.2, r.y) * smoothstep(0.85, 0.6, r.y);
  c += vec3(3.4) * smoothstep(0.86, 0.95, r.y);
  c += uTeam * uFire * smoothstep(-0.1, -0.7, r.y) * 0.35;
  return c;
}
void main() {
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN);
  if (dot(N, V) > 0.0) N = -N;
  float seam = 1.0;
  if (vPart > 0.5 && vPart < 1.5) { // panel lines cut into the ball
    vec3 d = normalize(vP - vec3(0.0, 4.55, 0.0)), q = abs(d);
    float l = min(min(abs(q.x - q.y), abs(q.y - q.z)), min(abs(q.x - q.z), min(q.x, min(q.y, q.z))));
    seam = smoothstep(0.012, 0.035, l);
  }
  vec3 R = reflect(V, N);
  float F = pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 col;
  if (vPart > 1.5 && vPart < 2.5) col = room(R) * (0.05 + 0.9 * F) + vec3(0.012);
  else if (vPart > 2.5) col = uTeam * 4.0;
  else {
    vec3 gold = mix(vec3(1.0, 0.56, 0.13), vec3(1.0, 0.93, 0.8), F);
    col = gold * room(R) * mix(0.25, 1.0, seam) + gold * 0.09 + (1.0 - seam) * uTeam * 1.2;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const part = (g, id) => { g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1)); return g; };
const lathe = (pts, seg = 72) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// a blade that leans out, sweeps round and closes on the ball
function blade(turn) {
  const pts = [], up = 14;
  for (let i = 0; i <= up; i++) {
    const u = i / up, a = turn + u * 1.5, r = 0.3 + 0.98 * Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.62);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 1.15 + u * 3.7, Math.sin(a) * r));
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 1, 10, false);
  // flatten the tube into a tapering blade
  const p = g.attributes.position, c = new THREE.CatmullRomCurve3(pts), v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i <= 60; i++) {
    const u = i / 60; c.getPointAt(u, o);
    const out = new THREE.Vector3(o.x, 0, o.z).normalize(), w = 0.3 * (1 - 0.75 * u) + 0.05;
    for (let k = 0; k <= 10; k++) {
      const n = i * 11 + k; v.fromBufferAttribute(p, n).sub(o);
      const d = v.dot(out); v.addScaledVector(out, -d); v.multiplyScalar(w).addScaledVector(out, d * 0.09).add(o);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export class Trophy {
  constructor(parent, tc) {
    this.root = new THREE.Group();
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTeam: { value: new THREE.Color(tc.main) }, uFire: { value: 0.6 } } });
    const geos = [
      part(lathe([[0, 0], [1.5, 0], [1.5, 0.12], [1.36, 0.2], [1.36, 0.62], [1.25, 0.7], [0, 0.7]]), 2),
      part(lathe([[1.375, 0.36], [1.385, 0.36], [1.385, 0.46], [1.375, 0.46]]), 3),
      part(lathe([[0, 0.7], [1.05, 0.7], [1.0, 0.8], [0.62, 0.9], [0.36, 1.05], [0.27, 1.35], [0.24, 1.9], [0.33, 2.5], [0.62, 3.05], [0.86, 3.45], [0.8, 3.5], [0, 3.35]]), 0),
      part(new THREE.SphereGeometry(1.12, 64, 40).translate(0, 4.55, 0), 1),
      ...[0, 1, 2].map((i) => part(blade((i * Math.PI * 2) / 3), 0)),
    ];
    for (const g of geos) this.root.add(new THREE.Mesh(g, this.mat));
    parent.add(this.root);
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.root.children) m.geometry.dispose();
    this.mat.dispose();
  }
}
