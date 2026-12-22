// The view from inside the black hole.
import { NOISE_GLSL, BEND_GLSL } from '../blackHole.js';

export const SKY = /* glsl */ `
  precision highp float; varying vec3 vP; uniform float uTime, uGlow; uniform vec3 uGate; ${NOISE_GLSL} ${BEND_GLSL}
  vec3 stars(vec3 d) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float k = i == 0 ? 60.0 : 130.0; vec3 g = d * k, id = floor(g), f = fract(g) - 0.5; float h = hash13(id + float(i) * 31.0);
      vec3 o = vec3(hash13(id + 5.0), hash13(id + 9.0), hash13(id + 13.0)) - 0.5;
      c += step(0.965, h) * smoothstep(0.2, 0.0, length(f - o * 0.6)) * mix(vec3(1.0, 0.75, 0.55), vec3(0.65, 0.8, 1.0), fract(h * 91.0)) * (0.3 + 2.0 * pow(fract(h * 517.0), 6.0));
    }
    return c;
  }
  void main() {
    vec3 d = normalize(vP);
    // we float close to the hole, a little above its disk, looking across it
    vec3 ro = vec3(-0.9, 0.62, -3.3), f = normalize(-ro), X = normalize(cross(vec3(0.0, 1.0, 0.0), f)), Y = cross(f, X);
    vec3 gx = normalize(cross(vec3(0.0, 1.0, 0.0), uGate)), gy = cross(uGate, gx);
    vec3 rd = normalize(X * dot(d, gx) + Y * dot(d, gy) + f * dot(d, uGate));
    vec4 h = bend(ro, rd, uTime, uGlow * 0.35, 1.0);
    float dust = fbm3(rd * 3.0 + 4.0);
    vec3 sky = stars(rd) + mix(vec3(0.05, 0.02, 0.05), vec3(0.02, 0.035, 0.09), dust) * smoothstep(0.35, 0.9, fbm3(rd * 2.0)) * 0.9;
    vec3 c = h.rgb * (0.62 + uGlow) + sky * (1.0 - h.a);
    gl_FragColor = vec4(c, 1.0);
  }`;
