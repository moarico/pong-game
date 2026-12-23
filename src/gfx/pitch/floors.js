// The other playing surfaces: hardwood, black glass with neon lines, and Martian sand.
// Each returns the lit colour; `spill` is light from boards, goals and boosting cars.
export const FLOORS = /* glsl */ `
// basketball lines, in metres: centre circle, three-point arc, key and free-throw circle
float courtDist(vec2 p) {
  vec2 a = abs(p);
  float edge = abs(wallDist(p) - RR - 1.15);
  float d = min(edge, a.y);
  d = min(d, abs(length(p) - 9.6));
  d = min(d, abs(length(p) - 3.0));
  float yy = HZ - 5.0 - a.y; // out from under the hoop
  d = min(d, yy > -1.0 ? abs(length(vec2(a.x, yy)) - 22.0) : max(abs(a.x - 22.0), -yy - 6.0));
  vec2 k = vec2(a.x - 6.5, a.y - (HZ - 21.0));
  if (k.y > -0.2) d = min(d, abs(k.x));
  if (k.x < 0.2) d = min(d, abs(k.y));
  if (k.y < 0.3) d = min(d, abs(length(vec2(a.x, k.y)) - 6.5));
  return d;
}
vec3 reflectFloor(vec3 V, vec2 n, float blur) {
  vec3 R = reflect(V, vec3(0.0, 1.0, 0.0));
  return uReflectOn > 0.5 ? mirrorSample(n, blur) : skyBase(normalize(R + vec3(0.0, 0.05, 0.0))) * 0.6;
}
vec3 woodFloor(vec2 p, vec3 V, float cosT, float shadow, float ao, vec3 spill) {
  // strips run the length of the court
  float row = floor(p.x / 0.36), shift = hash11(row + 7.0) * 9.0, len = floor((p.y + shift) / 4.2);
  float tone = hash12(vec2(row, len));
  float px = fwidth(p.x) / 0.36;
  float grain = vnoise(vec2(p.x * 26.0 + tone * 40.0, p.y * 1.3)) * 0.6 + vnoise(vec2(p.x * 70.0, p.y * 3.0 + tone * 9.0)) * 0.4;
  vec3 alb = mix(vec3(0.44, 0.235, 0.095), vec3(0.62, 0.38, 0.175), mix(tone, 0.5, clamp(px * 0.8, 0.0, 0.7))) * (0.86 + 0.24 * mix(grain, 0.5, clamp(px * 2.5, 0.0, 1.0)));
  float gap = min(abs(fract(p.x / 0.36) - 0.5) * -2.0 + 1.0, (0.5 - abs(fract((p.y + shift) / 4.2) - 0.5)) * 24.0);
  alb *= 1.0 - 0.45 * smoothstep(0.06, 0.0, gap) * clamp(1.0 - px * 3.0, 0.0, 1.0);
  vec2 a = abs(p);
  vec3 team = mix(vec3(0.012, 0.07, 0.36), vec3(0.62, 0.13, 0.012), step(0.0, p.y));
  float key = step(a.x, 6.5) * step(HZ - 21.0, a.y);
  float apron = step(wallDist(p), RR + 1.15);
  alb = mix(alb, team * (0.85 + 0.3 * grain), max(key, apron) * 0.92);
  alb = mix(alb, vec3(0.62, 0.13, 0.012), step(length(p), 3.0) * 0.9);
  float d = courtDist(p), w = max(fwidth(d), 1e-4);
  alb = mix(alb, vec3(0.86), (1.0 - smoothstep(0.075 - w * 0.5, 0.075 + w * 0.75, d)) * clamp(0.18 / w, 0.0, 1.0));
  vec3 light = uSun * shadow * max(uLightDir.y, 0.0) + ambient(vec3(0.0, 1.0, 0.0));
  vec3 col = alb * light * ao + alb * spill * 0.8;
  float F = 0.05 + 0.95 * pow(1.0 - cosT, 4.0);
  col = mix(col, reflectFloor(V, vec2(tone - 0.5, grain - 0.5) * 0.004, 0.02), F * 0.6 * (0.6 + 0.4 * ao));
  vec3 H = normalize(uLightDir - V);
  return col + uSun * pow(max(H.y, 0.0), 260.0) * 0.8 * shadow;
}
vec3 neonFloor(vec2 p, vec3 V, float cosT, float ao, vec3 spill, float dist) {
  vec2 g = abs(fract(p / 4.0 + 0.5) - 0.5) * 4.0, w = fwidth(p) + 1e-4;
  float grid = max((1.0 - smoothstep(0.02, 0.02 + w.x * 1.4, g.x)) * clamp(0.09 / w.x, 0.0, 1.0), (1.0 - smoothstep(0.02, 0.02 + w.y * 1.4, g.y)) * clamp(0.09 / w.y, 0.0, 1.0));
  float halo = exp(-min(g.x, g.y) * 7.0) * 0.05;
  vec3 team = mix(vec3(0.03, 0.5, 1.0), vec3(1.0, 0.06, 0.42), smoothstep(-14.0, 14.0, p.y));
  // a pulse rolls out from the middle
  float pulse = pow(max(0.0, 1.0 - abs(fract(uTime * 0.16) * 70.0 - length(p)) * 0.14), 2.0);
  vec3 em = team * (grid * (0.55 + 2.6 * pulse) + halo * (1.0 + 4.0 * pulse));
  float d = lineDist(p);
  em += mix(team, vec3(1.0), 0.45) * (lineMask(p, 0.07) * 3.2 + exp(-d * 5.0) * 0.16);
  vec3 col = vec3(0.004, 0.005, 0.012) + spill * 0.05;
  float F = 0.09 + 0.91 * pow(1.0 - cosT, 4.0);
  col = mix(col, reflectFloor(V, (vec2(vnoise(p * 1.3), vnoise(p * 1.3 + 30.0)) - 0.5) * 0.003, 0.01), F * 0.8);
  return (col + em * mix(0.35, 1.0, uLamps)) * (0.3 + 0.7 * ao);
}
vec3 sandFloor(vec2 p, vec3 V, float cosT, float shadow, float ao, vec3 spill, float dist) {
  // wind ripples, small stones and patches of darker basalt sand
  float warp = fbm(p * 0.22) * 5.0, near = smoothstep(40.0, 6.0, dist);
  float rip = sin(p.y * 7.5 + p.x * 1.6 + warp * 3.0), rip2 = cos(p.y * 7.5 + p.x * 1.6 + warp * 3.0);
  float macro = fbm(p * 0.09 + 4.0), fine = vnoise(p * 19.0) * 0.6 + vnoise(p * 43.0) * 0.4;
  vec3 alb = mix(vec3(0.21, 0.068, 0.027), vec3(0.42, 0.165, 0.066), macro * 0.75 + 0.25 * mix(0.5, fine, near));
  alb = mix(alb, vec3(0.09, 0.045, 0.035), smoothstep(0.56, 0.74, fbm(p * 0.16 + 20.0)) * 0.6);
  vec2 id = floor(p * 2.6), r = hash22(id), q = fract(p * 2.6) - 0.5 - (r - 0.5) * 0.6;
  float stone = step(0.86, r.x) * smoothstep(0.1 + 0.1 * r.y, 0.06 + 0.08 * r.y, length(q)) * near;
  vec3 N = normalize(vec3(-0.1 * rip2 * near + stone * q.x * 4.0, 1.0, -0.36 * rip2 * near + stone * q.y * 4.0));
  alb *= (0.9 + 0.13 * rip * near) * (1.0 - 0.35 * stone);
  alb = mix(alb, vec3(0.8, 0.74, 0.68), lineMask(p, 0.075) * 0.85 * (0.75 + 0.25 * fine));
  vec3 light = uSun * shadow * max(dot(N, uLightDir), 0.0) + ambient(N);
  return alb * light * ao + alb * spill * 0.7;
}
`;
