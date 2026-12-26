// Shaders for the ground, sea, towers and trees outside the stadium.
import { NOISE, ATMOS } from '../glsl.js';

export const VERT = `varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const GROUND_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN;
${NOISE}
${ATMOS}
float band(float d, float w) { float f = fwidth(d); return (1.0 - smoothstep(w - f, w + f, abs(d))) * clamp(w * 2.0 / max(f, 1e-4), 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN);
  vec2 p = vW.xz;
  float r = length(p);
  vec3 toP = vW - cameraPosition;
  float slope = 1.0 - N.y;
  float n = fbm(p * 0.02), n2 = vnoise(p * 0.35);
  vec3 grass = mix(vec3(0.035, 0.085, 0.018), vec3(0.09, 0.13, 0.035), n) * (0.75 + 0.5 * n2);
  vec3 alb = grass;
  vec3 em = vec3(0.0);
  float hgt = vW.y;
  // plaza round the stadium
  float rr = length(p * vec2(1.0, 0.92));
  float plaza = 1.0 - smoothstep(136.0, 138.0, rr);
  vec3 pave = vec3(0.17, 0.165, 0.16) * (0.85 + 0.3 * vnoise(floor(p / 1.2) + 0.5));
  pave *= 1.0 - 0.35 * max(band(fract(rr / 12.0) - 0.5, 0.012), band(fract(atan(p.y, p.x) * 11.459) - 0.5, 0.01));
  alb = mix(alb, pave, plaza);
  float lampR = abs(fract(atan(p.y, p.x) * 7.64) - 0.5) / 7.64 * rr;
  em += vec3(1.0, 0.6, 0.28) * exp(-length(vec2(lampR, rr - 131.0)) * 0.24) * 0.55 * smoothstep(118.0, 126.0, rr) * smoothstep(150.0, 138.0, rr) * (0.35 + uNight);
  // ring road and city streets
  float city = smoothstep(170.0, 190.0, r) * (1.0 - smoothstep(1250.0, 1700.0, r)) * smoothstep(-1.2, -0.9, hgt) * (1.0 - smoothstep(8.0, 30.0, hgt));
  vec2 g = mat2(0.94, -0.342, 0.342, 0.94) * p;
  vec2 cell = vec2(96.0, 72.0);
  vec2 q = abs(fract(g / cell + 0.5) - 0.5) * cell;
  float road = max(1.0 - smoothstep(6.0, 7.0, q.x), 1.0 - smoothstep(5.0, 6.0, q.y));
  vec2 id = floor(g / cell + 0.5);
  float park = step(0.8, hash12(id + 3.0));
  vec3 block = mix(vec3(0.12, 0.115, 0.11) * (0.7 + 0.6 * hash12(id)), grass, park);
  vec3 tar = vec3(0.028, 0.029, 0.033);
  alb = mix(alb, mix(block, tar, road), city * 0.96);
  // street light pools and moving traffic
  vec2 lp = abs(fract(g / 24.0 + 0.5) - 0.5) * 24.0;
  em += vec3(1.0, 0.56, 0.22) * exp(-dot(lp, lp) * 0.03) * road * city * (0.12 + 0.5 * uNight);
  float lane = g.y * 0.045 + uTime * 0.35 * sign(fract(g.x / cell.x + 0.5) - 0.5);
  float cars = step(0.62, hash12(vec2(floor(lane), floor(g.x / cell.x + 0.5)))) * smoothstep(0.3, 0.0, abs(fract(lane) - 0.5)) * (1.0 - smoothstep(1.0, 2.0, abs(q.x - 2.6)));
  em += mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.07, 0.03), step(0.0, fract(g.x / cell.x + 0.5) - 0.5)) * cars * city * (0.5 + 1.6 * uNight);
  // beach, rock and snow
  alb = mix(alb, vec3(0.42, 0.33, 0.2), (1.0 - smoothstep(-1.6, -0.95, hgt)) * smoothstep(-9.0, -5.0, hgt));
  float rock = smoothstep(0.2, 0.42, slope + (n - 0.5) * 0.2) * smoothstep(20.0, 80.0, hgt);
  alb = mix(alb, vec3(0.13, 0.11, 0.1) * (0.6 + 0.8 * fbm(vec2(hgt * 0.05, dot(p, vec2(0.02))))), rock);
  alb = mix(alb, vec3(0.8, 0.84, 0.9), smoothstep(430.0, 620.0, hgt + n * 160.0) * (1.0 - smoothstep(0.35, 0.6, slope)));
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) + ambient(N);
  vec3 col = alb * light;
  if (uSnow > 0.01) col = mix(col, vec3(0.8, 0.86, 0.96) * light, uSnow * 0.8 * smoothstep(0.6, 0.9, N.y) * (1.0 - road * city * 0.7));
  if (uWet > 0.01) { vec3 R = reflect(normalize(toP), N); col = mix(col * 0.7, skyBase(vec3(R.x, abs(R.y), R.z)), 0.4 * uWet * (road * city + plaza) * pow(1.0 - max(-normalize(toP).y, 0.0), 3.0)); }
  col += em * uLamps;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

export const SEA_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN;
${NOISE}
${ATMOS}
void main() {
  vec3 toP = vW - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  vec2 p = vW.xz;
  float t = uTime;
  vec2 g = vec2(0.0);
  float amp = 1.0, fr = 0.03;
  for (int i = 0; i < 5; i++) {
    float a = float(i) * 2.4 + 0.5;
    vec2 d = vec2(cos(a), sin(a));
    float fade = clamp(1.0 - dist * fr * 0.0035, 0.0, 1.0);
    g += d * cos(dot(p, d) * fr + t * sqrt(9.8 * fr) + vnoise(p * fr * 0.7) * 5.0) * 0.055 * amp * fade;
    fr *= 2.1; amp *= 0.9;
  }
  g += (vec2(vnoise(p * 0.9 + t), vnoise(p * 0.9 - t + 40.0)) - 0.5) * 0.16 * clamp(1.0 - dist / 700.0, 0.0, 1.0);
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 R = reflect(V, N); R.y = abs(R.y);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  F = mix(F, min(F, 0.75), 0.6);
  vec3 deep = vec3(0.006, 0.028, 0.045) * (uSun * 0.2 + uAmbUp * 1.4);
  vec3 col = mix(deep, skyBase(normalize(R + vec3(0.0, 0.03, 0.0))), F);
  float rough = mix(420.0, 60.0, clamp(dist / 2500.0, 0.0, 1.0));
  vec3 H = normalize(uSunDir - V);
  col += uSunGlow * 5.0 * pow(max(dot(N, H), 0.0), rough) * (1.0 + 1.6 * step(0.72, vnoise(p * 0.5 + t * 0.8)));
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

export const TOWER_VERT = /* glsl */ `
attribute vec4 aSeed; // style, tint, lit share, crown
varying vec3 vW, vN, vL; varying vec4 vS; varying vec3 vSize;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vL = position * vSize;
  vN = normalize(mat3(instanceMatrix) * (normal / (vSize * vSize)));
  vW = w.xyz; vS = aSeed;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const TOWER_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vL; varying vec4 vS; varying vec3 vSize;
${NOISE}
${ATMOS}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  vec3 V = normalize(toP);
  vec3 wall = mix(mix(vec3(0.3, 0.3, 0.32), vec3(0.42, 0.34, 0.27), step(0.45, vS.y)), vec3(0.09, 0.11, 0.14), step(0.7, vS.y));
  vec3 light = uSun * max(dot(N, uLightDir), 0.0) + ambient(N);
  vec3 col;
  if (N.y > 0.5) {
    col = wall * 0.5 * light;
  } else {
    vec2 uv = vec2(abs(N.x) > abs(N.z) ? vL.z : vL.x, vL.y);
    uv.x += vS.x * 40.0;
    float bay = mix(2.4, 4.6, fract(vS.x * 7.3)), fl = 3.7;
    vec2 g = uv / vec2(bay, fl);
    vec2 id = floor(g), f = fract(g);
    vec2 fw = fwidth(g);
    float style = fract(vS.x * 3.1);
    vec2 m = style < 0.34 ? vec2(0.05, 0.2) : style < 0.67 ? vec2(0.24, 0.24) : vec2(0.14, 0.12);
    vec2 a = smoothstep(m - fw, m + fw, f) * smoothstep(m - fw, m + fw, 1.0 - f);
    float cover = (1.0 - 2.0 * m.x) * (1.0 - 2.0 * m.y);
    float blur = clamp(max(fw.x, fw.y) * 1.3 - 0.25, 0.0, 1.0);
    float win = mix(a.x * a.y, cover, blur);
    vec3 R = reflect(V, N);
    float F = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
    vec3 glass = skyBase(normalize(vec3(R.x, abs(R.y) + 0.03, R.z))) * F * (0.8 + 0.4 * hash12(id)) + vec3(0.01, 0.014, 0.02);
    glass += uSun * pow(max(dot(R, uLightDir), 0.0), 60.0) * 1.4;
    float on = step(1.0 - vS.z * (0.25 + 0.75 * uNight), hash12(id + floor(vS.x * 91.0)));
    vec3 tone = mix(vec3(1.0, 0.62, 0.3), vec3(0.75, 0.86, 1.0), step(0.72, hash12(vec2(id.y, vS.x * 50.0))));
    // rooms: two panes each, light falling off below the ceiling, blinds half down here and there
    vec2 pane = abs(vec2(fract(f.x * 2.0) - 0.5, f.y - 0.5)) * 2.0;
    float room = (0.35 + 0.75 * f.y) * (1.0 - 0.6 * smoothstep(0.72, 0.95, pane.x) * (1.0 - blur)) * mix(1.0, 0.25, step(0.7, hash12(id + 7.0)) * step(0.5, f.y));
    on *= mix(room, 0.65, blur) * (0.35 + 0.9 * hash12(id * 1.7 + 3.0));
    float avg = vS.z * (0.25 + 0.75 * uNight);
    vec3 lit = tone * mix(on * (0.5 + 0.8 * hash12(id.yx)), avg * 0.5, blur) * (0.7 + 1.1 * uNight);
    col = mix(wall * light, glass + lit * uLamps, win);
    col *= 0.7 + 0.3 * smoothstep(0.0, 40.0, vL.y);
    // light line round the crown of some towers
    float top = vSize.y - vL.y;
    vec3 cc = vS.w < 0.33 ? vec3(0.1, 0.45, 1.0) : vS.w < 0.6 ? vec3(1.0, 0.35, 0.06) : vec3(0.0);
    col += cc * smoothstep(2.6, 1.6, abs(top - 3.2)) * 2.6 * (0.3 + uNight) * uLamps;
  }
  if (uSnow > 0.01 && N.y > 0.5) col = vec3(0.8, 0.86, 0.96) * light;
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;

export const TREE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW, vN, vC; varying vec4 vM; varying vec3 vL;
${NOISE}
${ATMOS}
void main() {
  vec3 N = normalize(vN);
  vec3 toP = vW - cameraPosition;
  float leaf = step(0.5, vM.w);
  float n = vnoise(vW.xz * 2.3 + vW.y * 1.9) * 0.6 + vnoise(vW.xy * 5.1) * 0.4;
  N = normalize(N + (n - 0.5) * 0.9 * leaf);
  vec3 alb = vC * mix(1.0, 0.55 + 0.9 * n, leaf);
  float back = pow(max(dot(normalize(toP), uLightDir), 0.0), 2.0);
  vec3 light = uSun * (max(dot(N, uLightDir), 0.0) + 0.45 * back * leaf) + ambient(N);
  vec3 col = alb * light * mix(1.0, vM.z, 1.0);
  if (uSnow > 0.01) col = mix(col, vec3(0.75, 0.82, 0.92) * light, uSnow * smoothstep(0.1, 0.6, N.y) * 0.85);
  gl_FragColor = vec4(applyHaze(col, toP), 1.0);
}`;
