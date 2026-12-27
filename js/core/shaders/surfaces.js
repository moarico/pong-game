// The look of each kind of surface: world, nature, people, guns and so on.
export const FRAG = {
  // guns, props, vehicles: painted vertex colours; ids 1 and 2 are recoloured per instance
  prop: /* glsl */`
uniform sampler2D uNoise;
#ifdef TINT
varying vec4 vA, vB;
#else
const vec4 vA = vec4(0.), vB = vec4(0.);
#endif
void main() { float fa = floor(vA.a + .002), amb = vA.a - fa; amb = amb < .01 ? 1. : amb; vec3 a = vC.rgb; float id = floor(vU.x * 8.), code = vC.a; float met = step(.495, code); float ro = met > .5 ? (code - .5) / .49 : code / .49; vec3 em = vec3(0.);
  float shade = clamp(dot(a, vec3(.3, .59, .11)) / (id > 1.5 ? .078 : .245), 0., 2.6);
  if (id > .5 && id < 1.5 && fa > .5) { a = vA.rgb * shade; if (fa > 1.5) { met = 1.; ro = .24; } } else if (id > 1.5 && id < 2.5 && vB.a > 0.) { a = vB.rgb * shade; if (vB.a > 1.5) { met = 1.; ro = .24; } } else if (id > 3.5 && id < 4.5) { em = a * 2.6; }
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
#if defined(MERGED) && !defined(VIVID)
  // standing furniture and street things: sun-bleached, with grime and scuffs
  { vec3 q = vW * .55; float g1 = texture2D(uNoise, q.xz + q.y * .7).r, g2 = texture2D(uNoise, (q.xy + q.z) * 3.1).g; float l = dot(a, vec3(.3, .59, .11)); a = mix(vec3(l), a, .74); a *= mix(vec3(.50, .44, .37), vec3(1.), smoothstep(.24, .50, g1 * .6 + g2 * .4)); ro = clamp(ro + .22 * (g2 - .3), .1, 1.); detail(N, ro, vW, 19., .055); }
#endif
  vec3 c = lit(a, N, vW, clamp(ro, .06, 1.), met, clamp(vU.y * 1.15, .2, 1.) * amb, 0., PRIM) + em; gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // buildings: painted material layers in a texture array, tint and occlusion in the vertex colour
  build: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uNoise;
#ifdef TINT
varying vec4 vA, vB;
#endif
void main() { vec4 t = texture(uTA, vU); vec3 nr = texture(uTN, vU).xyz; vec3 N = normalize(vN); N = bump(N, vW, vU.xy, (nr.xy - .5) * 2.2); vec3 tint = vC.rgb * vC.rgb * 1.45; tint = mix(vec3(dot(tint, vec3(.3, .59, .11))), tint, .88); float ao = vC.a; vec2 du = vec2(vW.x + vW.z, vW.y) * .045; float dirt = texture2D(uNoise, du).r * .6 + texture2D(uNoise, du * vec2(4., 1.1)).g * .4; tint *= mix(vec3(1.), mix(vec3(.62, .56, .49), vec3(1.06), smoothstep(.26, .56, dirt)), mix(.3, 1., smoothstep(.86, .95, ao)));
#ifdef TINT
  tint *= vA.rgb; ao *= vA.a;
#endif
  float gl = step(nr.z, .06), ro = nr.z; if (gl < .5) detail(N, ro, vW, 15., .07); vec3 c = lit(t.rgb * tint, N, vW, ro, gl * .55, ao, 0., 0.);
#ifdef GHOST
  float fr = pow(max(1. - abs(dot(N, normalize(cameraPosition - vW))), 0.), 2.); vec3 g = vA.rgb; vec2 q = abs(fract(vU.xy * 2.) - .5); float ln = smoothstep(.46, .5, max(q.x, q.y)); gl_FragColor = vec4(tone(g * (1.1 + ln * 2. + fr)), .34 + .3 * ln + .2 * fr); return;
#endif
#ifdef GROW
  float gw = vB.x; if (gw < 1.) { float h = vB.y + vB.z * gw; if (vW.y > h) discard; c += vec3(.25, .75, 1.6) * smoothstep(.35, 0., h - vW.y); }
  float crack = vB.w; if (crack > 0.) { c *= mix(1., smoothstep(.0, .5, t.g + .55 - crack * .75), .8); }
#endif
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // trees, bushes, flowers, rocks
  nature: /* glsl */`
uniform sampler2DArray uTR;
#ifdef TINT
varying vec4 vA, vB;
#endif
void main() { float ly = floor(vC.a * 32.); vec4 t = texture(uTR, vec3(vU.xy, ly)); bool cut = ly > 6.5 && ly != 15.; bool leaf = cut && ly < 14.5; float al = 1.;
  // thin leaves would fade out in the small mips, so their mask is lifted there, then turned into soft multisampled edges
  if (cut) { vec2 q = vU.xy * 1024.; float lod = max(0., .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); float m = t.a * (1. + lod * .28); al = clamp((m - .5) / max(fwidth(m), .0001) + .5, 0., 1.); if (leaf) al *= smoothstep(1.1, 3.4, length(vW - cameraPosition)); /* branches in your face let you look through */ if (al < .05) discard; }
  else { float cd = length(vW - cameraPosition); if (cd < 2.6 && smoothstep(1., 2.6, cd) < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard; }
  vec3 a = t.rgb;
#ifdef TINT
  a *= leaf ? mix(vec3(.62, .50, .42), vA.rgb, smoothstep(-.015, .03, t.g - t.r)) : vB.rgb; // twigs stay wood whatever the leaves are
#endif
  vec3 N = normalize(vN); float ao = vC.r; float thru = leaf ? .85 : cut ? .6 : 0.;
  vec3 c = lit(a * (.45 + .55 * ao), N, vW, cut ? .78 : .9, 0., ao, thru, 0.); if (leaf) c += a * (uSkyC * .28 + uSunC * .045) * (.35 + .65 * ao); gl_FragColor = vec4(tone(haze(c, vW)), al); }`,
  // cars: photographed parts, tinted paint under a clear coat, road dust low down, lamps that light up
  car: /* glsl */`
uniform sampler2DArray uCT, uCM;
varying vec4 vA, vB;
void main() { float ly = floor(vC.a * 32.); vec3 a = texture(uCT, vec3(vU.xy, ly)).rgb, nr = texture(uCM, vec3(vU.xy, ly)).xyz; vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.); N = bump(N, vW, vU.xy, (nr.xy - .5) * vec2(1.6, -1.6)); float met = step(.5, nr.z), ro = met > .5 ? (nr.z - .55) / .45 : nr.z / .45; float h = vC.r, coat = 0., ao = mix(.35, 1., smoothstep(.02, .24, h)) * (N.y < -.2 ? .6 : 1.); vec3 em = vec3(0.);
  if (vC.g > .5) { a = vA.rgb; ro = .42; met = 0.; coat = 1.; } else if (ly == 6. || ly == 8.) { ro = .45; coat = ly == 6. ? 1. : .6; a = min(a, vec3(.78)); } else if (ly == 4. || ly == 12. || ly == 17.) ao *= .55; else if (ly == 2. || ly == 11. || ly == 13. || ly == 18.) { em = a * a * (.25 + vB.r * 7.); ro = .12; }
  float dust = smoothstep(.40, .08, h) * .5 + .05; a = mix(a, vec3(.20, .16, .115), dust * (coat > 0. ? 1. : .5)); ro = mix(ro, .9, dust); a = mix(a, vec3(.02), vA.a * .85); coat *= (1. - dust * .8) * (1. - vA.a);
  vec3 c = lit(a, N, vW, clamp(ro, .08, 1.), met, ao, 0., .4) + em;
  if (coat > 0.) { vec3 V = normalize(cameraPosition - vW), M = normalize(vN) * (gl_FrontFacing ? 1. : -1.); float fr = coat * (.04 + .96 * pow(max(1. - max(dot(M, V), 0.), 0.), 5.)); vec3 H = normalize(V + uSun); c = mix(c, envAt(reflect(-V, M), .03) * ao, fr) + uSunC * SH * coat * pow(max(dot(M, H), 0.), 700.) * 5. * step(0., dot(M, uSun)); }
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // guns, boats, crates, the bus: one photographed sheet each. acol.a = layer * 2 + .5; 30 is paint (iA), 31 is a plain colour with roughness and metal in uv
  // iB.a: how much of the rarity finish covers it, iB.rgb its colour
  gear: /* glsl */`
uniform sampler2DArray uCT, uCM; uniform sampler2D uNoise;
#ifdef MERGED
const vec4 vB = vec4(0.);
#define vA vec4(1., 1., 1., vC.r * .99)
#else
varying vec4 vA, vB;
#endif
void main() { float ly = floor(vC.a * 32.); bool flatC = ly > 29.5; vec3 a, nr; vec3 V = normalize(cameraPosition - vW), M = normalize(vN) * (gl_FrontFacing ? 1. : -1.), N = M; float met, ro, coat = 0.;
  vec3 tc = texture(uCT, vec3(vU.xy, min(ly, 29.))).rgb; nr = texture(uCM, vec3(vU.xy, min(ly, 29.))).xyz;
  if (flatC) { a = ly > 30.5 ? sqrt(vC.rgb) * mix(vec3(.5), vC.rgb, .5) * 2.3 + vC.rgb * .6 : vA.rgb; ro = vU.x; met = step(.4, vU.y); if (ly < 30.5) { coat = 1.; ro = .35; met = 0.; } }
  else { a = tc; N = bump(M, vW, vU.xy, (nr.xy - .5) * vec2(2., -2.)); met = step(.5, nr.z); ro = met > .5 ? (nr.z - .55) / .45 : nr.z / .45; }
  vec3 em = vec3(0.); float k = vB.a;
  if (k > 0. && !flatC) { float l = dot(a, vec3(.3, .59, .11)); vec2 q = vU.xy * 9.; float n = texture2D(uNoise, q * .11).r; float mask = k > 1. ? 1. : smoothstep(.56, .575, n); a = mix(a, vec3(l) * vec3(.80, .84, .92), .82); a = mix(a, vB.rgb * (.10 + sqrt(l) * 1.0), mask * min(k, 1.)); met = mix(met, 1., mask * .8 * min(k, 1.)); ro = mix(ro, .28, mask * .7); }
  if (k > .4 && !flatC) { // energy running through cracks in the finish, brighter the rarer it is
    vec2 q = vU.xy * 5.; float w = texture2D(uNoise, q * .23 + uTime * .010).r, n1 = texture2D(uNoise, q * .30 + w * .10).g; float st = smoothstep(.45, .9, k); float line = 1. - smoothstep(.0, .012 + .016 * st, abs(n1 - .5)); float halo = 1. - smoothstep(.0, .075, abs(n1 - .5)); float run = .30 + .70 * smoothstep(.35, .75, sin(uTime * 2.6 - (vU.x + vU.y) * 26. + w * 7.) * .5 + .5); vec3 E = vB.rgb / max(max(vB.r, vB.g), max(vB.b, .01)); E = E * E * 1.1 + .03; em = E * (line * 7. + halo * .55) * run * (.30 + st * 1.0); }
  float fl = floor(vA.a), amb = vA.a - fl; amb = amb < .01 ? 1. : amb;
  vec3 c = lit(a, N, vW, clamp(ro, .1, 1.), met, amb, 0., .55) + em;
  if (coat > 0.) { float fr = .04 + .96 * pow(max(1. - max(dot(M, V), 0.), 0.), 5.); vec3 H = normalize(V + uSun); c = mix(c, envAt(reflect(-V, M), .03), fr) + uSunC * SH * pow(max(dot(M, H), 0.), 700.) * 5. * step(0., dot(M, uSun)); }
  if (k > 0.) c += vB.rgb * k * 1.5 * pow(max(1. - max(dot(M, V), 0.), 0.), 2.6);
  gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  glass: /* glsl */`
void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float fr = .05 + .95 * pow(max(1. - max(dot(N, V), 0.), 0.), 5.); vec3 H = normalize(V + uSun); vec3 c = envAt(reflect(-V, N), .02) * fr + uSunC * sunShadow(vW, N) * pow(max(dot(N, H), 0.), 900.) * 6.; float a = clamp(.42 + fr, 0., 1.); gl_FragColor = vec4(tone(haze(c / a, vW)) * a, a); }`,
  // window panes: the sky in them, each pane hung a hair out of true, dust near the edges, a hard flash of sun
  pane: /* glsl */`
uniform sampler2D uNoise;
void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) discard;
  vec2 q = vec2(dot(vW.xz, vec2(abs(N.z), abs(N.x))), vW.y); vec2 cell = floor(q / vec2(1.25, 1.9)); vec2 h = fract(sin(vec2(dot(cell, vec2(12.99, 78.2)), dot(cell, vec2(39.3, 11.1)))) * 4375.5) - .5; float wob = texture2D(uNoise, q * .09).r - .5;
  vec3 M = normalize(N + (vec3(N.z, 0., -N.x) * (h.x * .05 + wob * .05) + vec3(0., 1., 0.) * (h.y * .04 + wob * .03)));
  float fr = .20 + .80 * pow(1. - max(dot(M, V), 0.), 3.5); vec3 R = reflect(-V, M); vec3 e = envAt(vec3(R.x, abs(R.y) + .04, R.z), .06); float roofs = smoothstep(.02, .16, R.y + (texture2D(uNoise, vec2(atan(R.x, R.z) * .9, .3)).g - .5) * .22); e *= mix(vec3(.30, .32, .38), vec3(1.), roofs);
  float dust = texture2D(uNoise, q * .35).g * .22 + .05; vec3 H = normalize(V + uSun); float sh = sunShadowFast(vW + N * .1, N); vec3 c = e * fr + (uSkyC * .16 + uSunC * sh * .05) * dust + uSunC * sh * pow(max(dot(M, H), 0.), 500.) * 5.; float a = clamp(.10 + fr * .85 + dust * .3, 0., .96); gl_FragColor = vec4(tone(haze(c / a, vW)) * a, a); }`,
  // people
  char: /* glsl */`
uniform sampler2DArray uCC, uCN;
void main() { vec3 a = texture(uCC, vU).rgb; vec3 nr = texture(uCN, vU).xyz; vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.); N = bump(N, vW, vU.xy * vec2(1., 1.), (nr.xy - .502) * vec2(1.5, -1.5)); float met = step(.51, nr.z), glow = step(nr.z, .03); float ro = met > .5 ? (nr.z - .60) / .40 : (nr.z - .08) / .34; 
#if FX > 0
  float skin = (1. - met) * (1. - glow) * smoothstep(.10, .30, (a.r - a.b) / max(a.r, .01)) * smoothstep(.75, .55, (a.r - a.b) / max(a.r, .01)) * step(a.b, a.g) * smoothstep(.10, .25, a.r); SSS = mix(vec3(.06), vec3(.42, .16, .08), skin); // skin tones let red light through; cloth only softens
  float fine = (1. - smoothstep(.25, .6, max(fwidth(vU.x), fwidth(vU.y)) * 1500.)) * (1. - skin); if (fine > .01) { vec4 q = noised(vec3(vU.xy * 1500., vU.z * 9.)); N = bump(N, vW, vU.xy, -q.yz * .07 * fine * (1. - met * .8)); ro += (q.x - .5) * .12 * fine; } // weave of the cloth, only as close as it can be seen
#endif
  vec3 c = lit(min(a, vec3(.80)), N, vW, clamp(ro, .12, 1.), met, vC.y, 0., .85); c += a * glow * 5.; c = mix(c, vec3(2.4, 2.4, 2.6), vC.x * .55); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // ground
  terrain: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uGround, uSplat, uNoise; uniform float uSize;
// two copies at different angles and sizes, mixed by noise, so the repeat never shows
void tap(vec2 p, float l, float m, out vec3 a, out vec3 n) { vec2 q = vec2(p.x * .82 + p.y * .57, p.y * .82 - p.x * .57) * .61; a = mix(texture(uTA, vec3(p, l)).rgb, texture(uTA, vec3(q, l)).rgb, m); n = mix(texture(uTN, vec3(p, l)).xyz, texture(uTN, vec3(q, l)).xyz, m); }
void main() { vec2 g = vW.xz / uSize + .5; vec4 gc = texture2D(uGround, g); vec4 sp = texture2D(uSplat, g); vec3 N0 = normalize(vN); float d = length(vW - cameraPosition); vec2 u = vW.xz * .42; float k = 1. / (1. + d * .02);
  float m1 = texture2D(uNoise, vW.xz * .013).r, m2 = texture2D(uNoise, vW.xz * .047 + .3).g, m3 = texture2D(uNoise, vW.xz * .21).b; float mm = smoothstep(.42, .58, m2 * .6 + m3 * .4);
  float cliff = smoothstep(.84, .70, N0.y + (m3 - .5) * .10) * (1. - .86 * smoothstep(.45, .75, gc.b) * smoothstep(.22, .50, N0.y + (m3 - .5) * .35 + (m2 - .5) * .3)); vec4 w = vec4(sp.r, sp.g, sp.b, 0.) * (1. - cliff); float left = max(0., 1. - w.x - w.y - w.z);
  float lf = smoothstep(.50, .62, m1 * .55 + m2 * .30 + m3 * .15) * .8; w.w = w.x * lf; w.x -= w.w;
  vec3 a = vec3(0.), n = vec3(0.), ta, tn; if (w.x > .01) { tap(u, 17., mm, ta, tn); a += ta * w.x / .5; n += tn * w.x; } if (w.w > .01) { tap(u * .9, 20., mm, ta, tn); a += ta * w.w / .5 * vec3(.92, .84, .78); n += tn * w.w; }
  if (w.y > .01) { tap(u * .8, 16., mm, ta, tn); a += ta * w.y / .5; n += tn * w.y; } if (w.z > .01) { tap(u * .7, 18., mm, ta, tn); a += ta * w.z / .6; n += tn * w.z; }
  if (left > .01) { vec3 b = abs(N0); b = pow(b, vec3(5.)); b /= b.x + b.y + b.z; vec2 ux = vW.zy * .11, uz = vW.xy * .11, uy = vW.xz * .11; vec3 rk = texture(uTA, vec3(ux, 19.)).rgb * b.x + texture(uTA, vec3(uz, 19.)).rgb * b.z + texture(uTA, vec3(uy, 19.)).rgb * b.y; vec3 rn = texture(uTN, vec3(ux, 19.)).xyz * b.x + texture(uTN, vec3(uz, 19.)).xyz * b.z + texture(uTN, vec3(uy, 19.)).xyz * b.y; a += rk * left / .5; n += rn * left; gc.rgb = mix(gc.rgb, mix(vec3(.25, .23, .215), gc.rgb * vec3(1.05, .95, .9) + .02, smoothstep(.09, .26, gc.r - gc.b)) * (.7 + .6 * m2), cliff); }
  vec3 al = gc.rgb * mix(vec3(1.), a, .55 + .45 * k) * (.72 + .56 * m1) * (.86 + .28 * m2); al = mix(al, al * vec3(1.14, 1.04, .74), smoothstep(.5, .72, m2) * sp.r * .5);
  vec3 N = bump(N0, vW, u, (n.xy - .5) * 2.2 * k); float ro = mix(1., n.z, .5); ro -= smoothstep(1.1, .05, vW.y) * w.y * .45; detail(N, ro, vW, 8., .13); vec3 c = lit(al, N, vW, ro, 0., gc.a, 0., 0.); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
  // roads and other strips laid on the ground: uv.x across, layer picks the look
  road: /* glsl */`
uniform sampler2DArray uTA, uTN; uniform sampler2D uNoise;
void main() { vec3 N0 = normalize(vN); bool as = vC.a > .5; float L = as ? 15. : 21.; vec2 u = vW.xz * (as ? .36 : .40); vec3 t = texture(uTA, vec3(u, L)).rgb * (as ? .30 : .92); vec3 nr = texture(uTN, vec3(u, L)).xyz; vec3 a = t * vC.rgb; float x = vU.x, y = vU.y;
  float m1 = texture2D(uNoise, vW.xz * .031).r, m2 = texture2D(uNoise, vW.xz * .17).g, m3 = texture2D(uNoise, vW.xz * .9).b; a *= (.62 + .76 * m1) * (.82 + .36 * m2); float ro = nr.z; float wear = smoothstep(.36, .56, m2 * .55 + m3 * .45);
  if (as) { float cr = abs(m1 - .5 + (m2 - .5) * .35 + (m3 - .5) * .06); a *= mix(.45, 1., smoothstep(.0, .008, cr)); float oil = smoothstep(.62, .72, m2 * .7 + m1 * .3); a *= 1. - .45 * oil; ro = mix(ro, .42, oil); }
  if (vU.z > .5) { a *= 1. + .16 * smoothstep(.5, .0, abs(abs(x) - vU.z * .5) - .35); float c = smoothstep(.10, .07, abs(x)) * step(.45, fract(y / 6.)); float e = smoothstep(.10, .07, abs(abs(x) - vU.z + .45)); a = mix(a, vec3(.50, .33, .07) * (t / .10), c * wear * .9); a = mix(a, vec3(.46) * (t / .10), e * wear * .8); ro = mix(ro, .6, max(c, e) * wear); }
  vec3 N = bump(N0, vW, u, (nr.xy - .5) * 2.); detail(N, ro, vW, 21., .09); vec3 c = lit(a, N, vW, ro, 0., 1., 0., 0.); gl_FragColor = vec4(tone(haze(c, vW)), 1.); }`,
};
