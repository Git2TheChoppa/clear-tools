// What props are made of: one texture array painted by code (rgb = albedo factor around 0.5, a = height for bump) and one material that draws it all.
// Geometry comes from kit.js and carries layer, roughness, metalness, emission and weathering per vertex, so a whole camp is a single draw call.
import * as THREE from 'three';
import { noiseTexture } from '../../render/noisetex.js';
import { GLSL_GLOBALS, GLSL_SHARED } from '../../render/globals.js';
import { drawSigns, SIGN_LAYERS } from './signs.js';

const NAMES = ['paint', 'wood', 'plank', 'log', 'bark', 'end', 'canvas', 'nylon', 'fabric', 'rust', 'galv', 'shingle', 'stone', 'ply', 'ground', 'web', 'rope', 'peel',
  'rock', 'straw'];
/** Layer index by name. The sign layers follow the painted ones. */
export const L = Object.fromEntries([...NAMES, ...SIGN_LAYERS].map((n, i) => [n, i]));
const COUNT = NAMES.length + SIGN_LAYERS.length;
/** Metres covered by one repeat, [across the grain, along the grain]. */
export const TILE = [[0.7, 0.7], [0.26, 1.7], [1.3, 2.6], [0.9, 2.4], [0.62, 1.5], [1, 1], [0.34, 0.34], [0.2, 0.2], [0.16, 0.16], [1.3, 1.3], [0.8, 2.4], [1.5, 1.2],
  [1.25, 1.25], [1.2, 1.2], [1.5, 1.5], [0.24, 0.24], [0.05, 0.05], [1.3, 2.6], [0.8, 0.8], [0.42, 0.42]];
/** Bump depth in metres for height 0..1. */
const DEPTH = [0.0006, 0.0016, 0.006, 0.010, 0.022, 0.003, 0.0011, 0.0006, 0.0022, 0.003, 0.016, 0.014, 0.05, 0.0014, 0.022, 0.0026, 0.006, 0.004, 0.016, 0.009];
while (DEPTH.length < COUNT) DEPTH.push(0);

/** The painter. One full-screen pass per layer; every pattern tiles. p = uv in repeats, returns linear albedo factor + height. */
const PAINT = /* glsl */`
precision highp float; precision highp int; uniform sampler2D uNoise, uPic; uniform int uLayer; in vec2 vUv; out vec4 oCol;
const float TAU = 6.2831853; float H(float i, float s) { return fract(sin(i * 127.1 + s * 311.7) * 43758.5453); } vec4 N(vec2 p) { return textureLod(uNoise, p, 0.0); }
  vec2 wrap(vec2 d) { return d - floor(d + 0.5); }
// growth rings cut lengthways, pushed aside by knots -> ring, fibre, knot darkness, slow warp
vec4 grain(vec2 p, float rings, int knots, float aspect) { float w = N(p).r - 0.5, ph = p.x * rings + w * rings * 0.42 + (N(p * vec2(4, 1)).r - 0.5) * 0.7, dk = 0.0;
  for (int i = 0; i < 5; i++) { if (i >= knots) break; float f = float(i); vec2 d = wrap(p - vec2(H(f, 1.0), H(f, 2.0)));
  float q = length(d * vec2(aspect, 5.6)) * 9.0 / (0.6 + H(f, 3.0)); if (q < 1.6) { float k = 1.0 - smoothstep(0.25, 1.6, q); ph = mix(ph, q * 3.2, k);
  dk = max(dk, 1.0 - smoothstep(0.12, 0.42, q)); } } float s = 0.5 + 0.5 * sin(ph * TAU);
  return vec4(s * s * s, N(p * vec2(9, 1)).b * 0.6 + N(p * vec2(23, 2)).b * 0.4, dk, w); }
vec4 wood(vec2 p) { vec4 g = grain(p, 9.0, 2, 1.0);
  float ck = smoothstep(0.9, 0.97, N(p * vec2(5, 1)).a) * 0.55, c = 0.53 * (1.0 - 0.2 * g.x + 0.26 * (g.y - 0.5) + 0.34 * g.w) * (1.0 - 0.62 * g.z) * (1.0 - 0.55 * ck);
  return vec4(c * vec3(1.0, 1.0 - 0.05 * g.x - 0.1 * g.z, 1.0 - 0.13 * g.x - 0.2 * g.z), 0.62 - 0.22 * g.x - 0.5 * ck + 0.2 * (g.y - 0.5)); }
// a wall of boards: gaps, butt joints, rusty nails that weep, checks; peel = what is left of the paint
vec4 boards(vec2 p, float n, bool peel) {
  float i = floor(p.x * n), f = p.x * n - i, ed = min(f, 1.0 - f), off = H(i, 5.0); vec4 g = grain(vec2(off + f / n * 1.9, p.y + off), 9.0, 1 + int(mod(i, 3.0)), 1.0);
    float tone = 0.76 + 0.46 * H(i, 7.0), gap = smoothstep(0.012, 0.03, ed), e = abs(p.y - H(i, 9.0)),
      butt = mod(i, 2.0) > 0.5 ? smoothstep(0.0008, 0.002, min(e, 1.0 - e)) : 1.0, nail = 0.0, tear = 0.0;
  for (int k = 0; k < 4; k++) { vec2 d = vec2((f - (k % 2 == 0 ? 0.22 : 0.78)) / n * 1.3, (p.y - (k < 2 ? 0.12 : 0.62)) * 2.6);
    nail = max(nail, 1.0 - smoothstep(0.004, 0.007, length(d)));
    if (d.y < 0.03) tear = max(tear, (1.0 - smoothstep(0.004, 0.02, abs(d.x + 0.01 * (N(p * 4.0).r - 0.5)))) * smoothstep(-0.34, 0.0, d.y)); }
  float ck = smoothstep(0.86, 0.95, N(vec2(off + p.x * 2.0, p.y + off)).a), stain = N(p * vec2(2, 1) + 0.3).r - 0.5,
      c = 0.5 * tone * (1.0 - 0.16 * g.x + 0.32 * (g.y - 0.5) + 0.45 * g.w + 0.5 * stain) * (1.0 - 0.5 * g.z) * (1.0 - 0.6 * ck) * (0.12 + 0.88 * gap) * (0.35 + 0.65 * butt), h = (0.7 - 0.2 * g.x - 0.45 * ck) * gap * butt;
    vec3 o = mix(c * vec3(1.0, 0.975, 0.94), vec3(0.2, 0.105, 0.05), tear * 0.42);
  if (peel) { float m = smoothstep(0.36, 0.5, N(p * vec2(2, 1)).r * 0.55 + N(p * vec2(6, 1)).a * 0.35 + 0.12 - ck * 0.5 + (H(i, 11.0) - 0.5) * 0.25 + 0.12 * (N(p * vec2(8, 4)).b - 0.5)) * gap;
    o = mix(o * 0.42, vec3(0.52 * (0.86 + 0.28 * N(p * vec2(3, 2)).r)), m); h = h * 0.7 + 0.3 * m; }
  return vec4(mix(o, vec3(0.13, 0.085, 0.055), nail), max(h, nail)); }
vec4 logw(vec2 p) { vec4 g = grain(p, 13.0, 5, 2.4); float chk = 0.0; for (int i = 0; i < 5; i++) {
  float f = float(i), d = p.x - H(f, 21.0) - (N(vec2(0.13 * f, p.y)).r - 0.5) * 0.09 - (N(vec2(0.13 * f + 0.4, p.y * 3.0)).r - 0.5) * 0.015; d -= floor(d + 0.5);
  float a = abs(p.y - H(f, 22.0)); chk = max(chk, (1.0 - smoothstep(0.002, 0.011 * (0.4 + H(f, 23.0)), abs(d))) * smoothstep(0.5, 0.3, min(a, 1.0 - a))); }
  float fine = smoothstep(0.88, 0.96, N(p * vec2(4, 1)).a),
    c = 0.52 * (1.0 - 0.13 * g.x + 0.32 * (g.y - 0.5) + 0.42 * g.w + 0.3 * (N(p * vec2(2, 1) + 0.6).r - 0.5)) * (1.0 - 0.6 * g.z) * (1.0 - 0.8 * chk) * (1.0 - 0.4 * fine);
  return vec4(c * vec3(1.02, 0.98 - 0.08 * g.z, 0.93 - 0.14 * g.z), 0.75 - 0.75 * chk - 0.28 * fine - 0.1 * g.x + 0.3 * (N(p * 3.0).r - 0.5)); }
vec4 bark(vec2 p) { float w = N(p).r - 0.5; vec2 q = p + vec2(w * 0.10 + 0.03 * (N(p * 2.0).r - 0.5), w * 0.05);
  float cell = N(q).g, f = smoothstep(0.45, 0.95, cell * 0.8 + N(p * vec2(3, 1)).a * 0.38), sc = N(p * vec2(4, 7)).b, fl = N(p * vec2(2, 5)).a,
    li = smoothstep(0.62, 0.74, N(p * 2.0 + vec2(0.3, 0.6)).r) * (1.0 - f),
    c = 0.55 * (0.74 + 0.5 * (sc - 0.5) + 0.8 * w + 0.24 * (1.0 - f) - 0.25 * smoothstep(0.7, 0.95, fl));
  vec3 o = mix(c * vec3(1.05, 0.97, 0.9), vec3(0.15, 0.10, 0.075), f);
  return vec4(mix(o, vec3(0.62, 0.66, 0.54), li * 0.55), (1.0 - f) * (0.6 + 0.5 * N(p * vec2(4, 6)).r) - 0.15 * smoothstep(0.7, 0.95, fl) + li * 0.06); }
vec4 endg(vec2 p) { vec2 q = (p - 0.5) * 2.0, r = q + vec2(0.05, -0.03);
  float d = length(r), a = atan(r.y, r.x), w = N(p).r - 0.5, ring = 0.5 + 0.5 * sin((d * 17.0 + w * 2.6 + 0.4 * (N(vec2(d * 0.5, 0.2)).r - 0.5)) * TAU), ck = 0.0;
  for (int i = 0; i < 7; i++) { float f = float(i), da = a - H(f, 31.0) * TAU - w * 0.5; da -= floor(da / TAU + 0.5) * TAU;
  ck = max(ck, (1.0 - smoothstep(0.004, 0.018 * H(f, 33.0) + 0.012, abs(da) * d)) * smoothstep(0.95 * H(f, 32.0), 0.98, d)); }
  float saw = N(vec2((r.x * 0.8 + r.y * 0.6) * 1.5, 0.1)).b - 0.5, rim = smoothstep(0.9, 0.94, length(q)),
    c = 0.54 * (1.06 - 0.26 * ring * ring - 0.24 * (1.0 - smoothstep(0.0, 0.3, d)) + 0.2 * saw + 0.4 * w) * (1.0 - 0.8 * ck);
  return vec4(mix(c * vec3(1.0, 0.95, 0.84), vec3(0.17, 0.12, 0.085), rim), mix(0.6 - 0.2 * ring - 0.6 * ck, 0.45, rim)); }
float weave(vec2 p, float n) { vec2 q = p * n, i = floor(q), f = q - i - 0.5; bool over = mod(i.x + i.y, 2.0) > 0.5; float a = over ? f.x : f.y, b = over ? f.y : f.x;
  return (1.0 - 3.2 * a * a) * (1.0 - 0.9 * b * b); }
vec4 canvas(vec2 p) { float t = weave(p, 56.0), slub = N(p * vec2(1, 9)).b * 0.5 + N(p * vec2(9, 1) + vec2(0.4, 0.0)).b * 0.5;
  return vec4(0.5 * (0.74 + 0.3 * t + 0.24 * (slub - 0.5) + 0.12 * (N(p).r - 0.5)) * vec3(1.0, 0.995, 0.98), t); }
vec4 nylon(vec2 p) { float t = weave(p, 96.0); vec2 q = fract(p * 20.0); q = min(q, 1.0 - q); float rip = 1.0 - smoothstep(0.03, 0.09, min(q.x, q.y));
  return vec4(vec3(0.5 * (0.93 + 0.1 * t + 0.1 * rip)), 0.35 + 0.2 * t + 0.45 * rip); }
vec4 fabric(vec2 p) { float t = weave(p, 26.0), fl = N(p * 2.0).b, y = H(floor(p.x * 26.0) * 7.0 + floor(p.y * 26.0) * 131.0, 41.0);
  return vec4(vec3(0.5 * (0.6 + 0.42 * t + 0.35 * (fl - 0.5) + 0.16 * (y - 0.5))), t * 0.85 + 0.15 * fl); }
vec4 webbing(vec2 p) { vec2 q = p * 4.0, i = floor(q), f = q - i; bool over = mod(i.x + i.y, 2.0) > 0.5;
  float a = over ? f.x : f.y, b = over ? f.y : f.x, e = min(a, 1.0 - a), th = N(over ? p * vec2(1, 9) : p * vec2(9, 1)).b, d = abs(a - 0.5),
    st = d < 0.09 || abs(d - 0.3) < 0.035 ? 1.9 : 0.86, dip = 1.0 - 1.5 * (b - 0.5) * (b - 0.5);
  return vec4(vec3(0.42 * st * (0.8 + 0.4 * (th - 0.5)) * smoothstep(0.0, 0.06, e) * (0.55 + 0.5 * dip)), smoothstep(0.0, 0.1, e) * dip); }
vec4 rope(vec2 p) { float s = fract(p.x * 3.0 + p.y * 3.0), t = 1.0 - (2.0 * s - 1.0) * (2.0 * s - 1.0), f = N(vec2(p.x + p.y, p.y * 3.0 - p.x * 2.0)).b;
  return vec4(0.5 * (0.45 + 0.6 * t + 0.4 * (f - 0.5)) * vec3(1.0, 0.98, 0.93), t); }
vec4 rust(vec2 p) { vec4 a = N(p), b = N(p * vec2(4, 3)), c = N(p * 7.0);
  float t = clamp(a.r * 0.62 + b.r * 0.3 + (c.b - 0.5) * 0.45 + (b.a - 0.5) * 0.22, 0.0, 1.0), pit = smoothstep(0.62, 0.8, c.r) * smoothstep(0.62, 0.35, a.r);
  vec3 o = mix(mix(vec3(0.10, 0.055, 0.036), vec3(0.25, 0.108, 0.05), smoothstep(0.18, 0.5, t)), vec3(0.40, 0.215, 0.10), smoothstep(0.55, 0.92, t));
  return vec4(o * (1.0 - 0.45 * pit), 0.4 + 0.5 * (t - 0.5) + 0.3 * (c.b - 0.5) - 0.3 * pit); }
vec4 galv(vec2 p) { vec4 r = rust(p * vec2(1, 2)); float wave = 0.5 + 0.5 * cos(p.x * 10.0 * TAU), nail = 0.0, run = 0.0; for (int k = 0; k < 3; k++) {
  float nv = 0.08 + 0.33 * float(k), i = floor(p.x * 5.0), h = H(i + float(k) * 25.4, 51.0); vec2 d = vec2((p.x * 5.0 - i - 0.5) * 0.16, (p.y - nv) * 2.4);
  nail = max(nail, 1.0 - smoothstep(0.005, 0.008, length(d)));
  if (d.y < 0.0) run = max(run, (1.0 - smoothstep(0.004, 0.03 * h + 0.012, abs(d.x))) * smoothstep(-0.8 * h, 0.0, d.y) * h); }
  float lap = p.y < 0.02 ? 1.0 : 0.0, sp = 0.5 + 0.35 * (N(p * vec2(2, 6)).g - 0.5) + 0.3 * (N(p * vec2(1, 3)).r - 0.5) + 0.2 * (N(p * vec2(6, 2)).b - 0.5),
    m = clamp(run * 0.8 + smoothstep(0.6, 0.78, N(p * vec2(1, 2) + vec2(0.2, 0.1)).r + 0.16 * (1.0 - wave) + 0.12 * (N(p * vec2(5, 4)).r - 0.5)) * 0.95 + lap * 0.5, 0.0, 1.0);
  return vec4(mix(mix(0.44 * (0.62 + 0.76 * sp) * (0.8 + 0.2 * wave) * vec3(1.0, 1.01, 1.02), r.rgb * 0.92, m), vec3(0.2, 0.15, 0.11), nail), max(wave * 0.94 * (1.0 - lap * 0.4), nail)); }
vec4 paint(vec2 p) { float s = smoothstep(0.93, 0.985, N(p * vec2(2, 3)).a) * 0.35;
  return vec4(vec3(0.5 * (1.0 + 0.05 * (N(p).r - 0.5) + 0.05 * (N(p).b - 0.5) - 0.12 * s)), 0.5 + 0.35 * (N(p + 0.5).b - 0.5) + 0.5 * (N(p).r - 0.5) - 0.4 * s); }
vec4 shingle(vec2 p) { float r = floor(p.y * 6.0), y = p.y * 6.0 - r, q = (p.x + r * 0.37) * 13.0, i = floor(q), lo = i + 0.8 * (H(mod(i, 13.0) + r * 40.0, 61.0) - 0.5),
    hi = i + 1.0 + 0.8 * (H(mod(i + 1.0, 13.0) + r * 40.0, 61.0) - 0.5); if (q < lo) { i -= 1.0; hi = lo; lo = i + 0.8 * (H(mod(i, 13.0) + r * 40.0, 61.0) - 0.5); }
  else if (q > hi) { i += 1.0; lo = hi; hi = i + 1.0 + 0.8 * (H(mod(i + 1.0, 13.0) + r * 40.0, 61.0) - 0.5); }
  float id = mod(i, 13.0) + r * 40.0, ed = min(q - lo, hi - q) / 13.0, jut = 0.06 * H(id, 62.0), f = N(vec2(p.x * 13.0, p.y + H(id, 64.0))).b,
    g = N(vec2(p.x * 6.0 + H(id, 65.0), p.y)).a, gap = smoothstep(0.0015, 0.005, ed), butt = smoothstep(jut, jut + 0.05, y),
    moss = smoothstep(0.58, 0.74, N(p).r + 0.1 * (f - 0.5)) * smoothstep(0.55, 0.1, y),
    c = 0.5 * (0.62 + 0.62 * H(id, 63.0)) * (0.92 + 0.44 * (f - 0.5) - 0.2 * smoothstep(0.6, 0.9, g)) * (0.22 + 0.78 * gap) * (0.35 + 0.65 * butt) * (1.0 - 0.75 * smoothstep(0.8, 0.99, y));
  return vec4(mix(c * vec3(1.02, 0.98, 0.92), vec3(0.16, 0.2, 0.06), moss * 0.55), butt * gap * (1.0 - 0.55 * y) + 0.12 * (f - 0.5) + 0.12 * moss); }
vec4 stone(vec2 p) { float w = (N(p).r - 0.5) * 0.09; vec2 q = (p + vec2(w, w * 0.7)) * 6.0, i = floor(q); float m1 = 9.0, m2 = 9.0, id = 0.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = i + vec2(x, y); float k = mod(c.y, 6.0) * 6.0 + mod(c.x, 6.0);
  vec2 d = (c + 0.18 + 0.64 * vec2(H(k, 71.0), H(k, 72.0)) - q) * vec2(1.0, 1.25); float l = dot(d, d); if (l < m1) { m2 = m1; m1 = l; id = k; }
  else if (l < m2) m2 = l; } float e = sqrt(m2) - sqrt(m1), st = smoothstep(0.05, 0.13, e), n = N(p * 2.0 + H(id, 73.0)).r, sp = N(p * 3.0).b, warm = H(id, 75.0),
    c = 0.42 * (0.4 + 0.55 * H(id, 74.0)) * (0.8 + 0.6 * (n - 0.5) + 0.5 * (sp - 0.5)), mo = 0.38 * (0.8 + 0.4 * (sp - 0.5));
  return vec4(mix(mo * vec3(1.0, 0.95, 0.86), c * vec3(0.98 + 0.22 * warm, 1.0, 1.08 - 0.3 * warm), st), st * (0.45 + 0.35 * smoothstep(0.1, 0.45, e)) + 0.25 * (n - 0.5) + 0.08 * sp); }
vec4 rock(vec2 p) { vec4 a = N(p), b = N(p * 3.0), c = N(p * 8.0);
  float ck = smoothstep(0.93, 0.985, N(p * vec2(1, 2) + (b.r - 0.5) * 0.06).a), li = smoothstep(0.66, 0.74, N(p * 2.0 + 0.37).r + 0.10 * (c.b - 0.5)),
    v = 0.5 * (0.86 + 0.62 * (a.r - 0.5) + 0.40 * (b.r - 0.5) + 0.42 * (c.b - 0.5)) * (1.0 - 0.6 * ck);
  vec3 o = v * mix(vec3(1.05, 1.0, 0.93), vec3(0.94, 1.0, 1.05), smoothstep(0.35, 0.65, b.r));
  return vec4(mix(o, vec3(0.50, 0.54, 0.42) * (0.8 + 0.4 * c.b), li * 0.6), 0.5 + 0.8 * (a.r - 0.5) + 0.5 * (b.r - 0.5) + 0.22 * (c.b - 0.5) - 0.5 * ck); }
// loose stalks in five directions, the upper ones covering the lower
vec4 straw(vec2 p) { vec3 o = vec3(0.16, 0.11, 0.05); float h = 0.0;
  const vec4 D[5] = vec4[5](vec4(17, 2, -1, 1), vec4(13, -3, 1, 2), vec4(19, 5, -2, 1), vec4(11, 7, -1, 2), vec4(23, -4, 1, 1)); for (int i = 0; i < 5; i++) {
  vec4 d = D[i]; vec2 q = vec2(dot(p, d.xy), dot(p, d.zw));
  float id = floor(q.x), f = abs(q.x - id - 0.5) * 2.0, k = N(vec2(id * 0.137 + float(i) * 0.21, q.y * 1.0)).b,
    on = smoothstep(0.42, 0.5, N(vec2(id * 0.071 + float(i) * 0.33, q.y * 0.5)).r + 0.1 * float(i % 2)) * smoothstep(1.0, 0.86, f);
  vec3 c = mix(vec3(0.44, 0.33, 0.15), vec3(0.72, 0.6, 0.34), k) * (0.75 + 0.35 * (1.0 - f * f)) * (0.7 + 0.08 * float(i)); o = mix(o, c, on);
  h = mix(h, 0.25 + 0.13 * float(i) + 0.12 * (1.0 - f * f), on); } return vec4(o, h); }
vec4 ply(vec2 p) { float s = 0.5 + 0.5 * sin((N(p).r * 9.0 + p.x * 3.0) * TAU), f = N(p * vec2(5, 1)).b, plug = 0.0; for (int i = 0; i < 3; i++) {
  float d = length(vec2(p.x - 0.15 - 0.7 * H(float(i), 81.0), (p.y - 0.1 - 0.8 * H(float(i), 82.0)) * 0.42) * 14.4);
  plug = max(plug, smoothstep(0.52, 0.47, d) * 0.5 + smoothstep(0.06, 0.02, abs(d - 0.5))); }
  return vec4(0.53 * (1.0 - 0.13 * s * s + 0.18 * (f - 0.5)) * (1.0 - 0.18 * plug) * vec3(1.0, 0.965, 0.9), 0.55 - 0.15 * s + 0.1 * f); }
vec4 ground(vec2 p) { float a = N(p).r, g = N(p * 3.0).b, st = smoothstep(0.42, 0.2, N(p).g) * smoothstep(0.5, 0.62, N(p * 2.0 + vec2(0.5, 0.0)).r),
    s2 = smoothstep(0.4, 0.15, N(p * 3.0 + vec2(0.3, 0.2)).g) * smoothstep(0.45, 0.6, N(p * 3.0 + vec2(0.2, 0.7)).r), s = max(st, s2 * 0.8) * 0.8,
    nd = smoothstep(0.86, 0.95, N(p * vec2(5, 3) + 0.2).a) * (1.0 - s);
  vec3 o = mix(0.5 * (0.66 + 0.6 * (a - 0.5) + 0.55 * (g - 0.5)) * vec3(1.06, 0.94, 0.78), vec3(0.5, 0.48, 0.44) * (0.7 + 0.6 * N(p * 2.0).b), s * 0.75);
  return vec4(mix(o, vec3(0.42, 0.26, 0.13), nd * 0.5), 0.3 + 0.5 * s + 0.2 * (g - 0.5) + 0.25 * (a - 0.5) + 0.1 * nd); }
void main() { vec2 p = vUv; switch (uLayer) { case 0: oCol = paint(p); break; case 1: oCol = wood(p); break; case 2: oCol = boards(p, 8.0, false); break;
  case 3: oCol = logw(p); break; case 4: oCol = bark(p); break; case 5: oCol = endg(p); break; case 6: oCol = canvas(p); break; case 7: oCol = nylon(p); break;
  case 8: oCol = fabric(p); break; case 9: oCol = rust(p); break; case 10: oCol = galv(p); break; case 11: oCol = shingle(p); break; case 12: oCol = stone(p); break;
  case 13: oCol = ply(p); break; case 14: oCol = ground(p); break; case 15: oCol = webbing(p); break; case 16: oCol = rope(p); break;
  case 17: oCol = boards(p, 8.0, true); break; case 18: oCol = rock(p); break; case 19: oCol = straw(p); break; default: oCol = texture(uPic, vec2(p.x, 1.0 - p.y)); }
  oCol = clamp(oCol, 0.0, 1.0); }
`;
let atlas = null;
/** The shared texture array, painted on the graphics card. 512 px layers from medium up, 256 on low. Pictures and signs follow in paintSigns(). */
export function propTextures(G) {
  const S = G.quality.tier === 'low' ? 256 : 512; if (atlas?.S === S) return atlas.rt.texture;
  const fresh = !atlas; atlas ??= { signs: 0 }; atlas.rt?.dispose(); atlas.S = S; atlas.G = G;
  const rt = (atlas.rt = new THREE.WebGLArrayRenderTarget(S, S, COUNT, { depthBuffer: false })), t = rt.texture; t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = G.quality.aniso; t.generateMipmaps = false;
  if (fresh) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    atlas.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3,
      vertexShader: 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PAINT,
      uniforms: { uNoise: { value: noiseTexture(G) }, uPic: { value: null }, uLayer: { value: 0 } }, depthTest: false, depthWrite: false });
    atlas.scene = new THREE.Scene(); const q = new THREE.Mesh(g, atlas.mat); q.frustumCulled = false; atlas.scene.add(q); atlas.cam = new THREE.Camera();
  }
  for (let i = 0; i < NAMES.length; i++) draw(i, i === NAMES.length - 1); const n = atlas.signs; atlas.signs = 0; for (let i = 0; i < n; i++) paintSigns(); return t;
}
function draw(layer, mips) {
  const { G, rt, mat, scene, cam } = atlas, R = G.renderer, keep = R.getRenderTarget(), ac = R.autoClear; mat.uniforms.uLayer.value = layer;
  rt.texture.generateMipmaps = mips; R.autoClear = false; R.setRenderTarget(rt, layer); R.render(scene, cam); R.setRenderTarget(keep); R.autoClear = ac;
}
/** Paint the next hand-lettered layer (a few tens of ms each, so the caller spreads them out). Returns false when all are done. */
export function paintSigns() {
  if (atlas.signs >= SIGN_LAYERS.length) return false;
  const n = SIGN_LAYERS[atlas.signs++], S = 512, t = new THREE.DataTexture(new Uint8Array(drawSigns(n, S).buffer), S, S); t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; atlas.mat.uniforms.uPic.value = t; draw(L[n], true); t.dispose();
  return atlas.signs < SIGN_LAYERS.length;
}

const VERT_PARS = /* glsl */`
attribute vec4 aMat, aFx; varying vec2 vPuv; varying vec4 vPmat, vPfx, vPinst; varying vec3 vPw, vPo;
#ifdef USE_BATCHING_COLOR
vec4 propInst(float i) { int s = textureSize(batchingColorTexture, 0).x, j = int(i); return texelFetch(batchingColorTexture, ivec2(j % s, j / s), 0); }
#endif
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uAtlas; uniform sampler2D uNoise; varying vec2 vPuv; varying vec4 vPmat, vPfx, vPinst; varying vec3 vPw, vPo;
const float PROP_DEPTH[${DEPTH.length}] = float[${DEPTH.length}](${DEPTH.map((d) => d.toFixed(5)).join(', ')});
vec4 pTex; vec2 pUv; float pLay, pAO, pSnow, pShade, pTrans;
// Radiance arriving from a direction: sky, a ragged wall of dark trees, ground. Stands in for an environment map, blurred by roughness.
vec3 propEnv(vec3 R, float rough) {
#ifdef PROP_INDOOR
  float up = R.y * 0.5 + 0.5; vec3 c = mix(uGndAmb.rgb * uGndAmb.w, uSkyAmb.rgb * uSkyAmb.w, up) * 0.31831; vec2 q = R.xz / max(abs(R.y), 0.2);
    return c * (0.5 + 1.1 * smoothstep(0.62, 0.75, texture2D(uNoise, q * 0.09 + R.yy * 0.2).r) * (1.0 - rough));
#else
  vec3 zen = uSkyAmb.rgb * uSkyAmb.w * 0.31831, gnd = uGndAmb.rgb * uGndAmb.w * 0.31831,
      hor = uFogCol.rgb + uFogSun.rgb * pow(max(dot(R, uSunDir.xyz), 0.0), max(uFogSun.w, 1.0)) * 0.5;
  float top = 0.17 + 0.16 * (texture2D(uNoise, vec2(atan(R.x, R.z) * 0.9, 0.37)).r - 0.5) + 0.07 * texture2D(uNoise, vec2(atan(R.x, R.z) * 4.0, 0.71)).a,
      w = 0.012 + rough * 0.55;
  vec3 sky = mix(hor, zen * 1.15, smoothstep(0.02, 0.65, R.y)), trees = hor * 0.10 + gnd * 0.35;
  return mix(mix(sky, trees, smoothstep(top + w, top - w, R.y) * 0.9), gnd, smoothstep(0.03 + w, -0.06 - w, R.y));
#endif
}
`;

const COLOR = /* glsl */`
  pLay = floor(vPmat.x * 255.0 + 0.5); pUv = vPuv; pTex = texture(uAtlas, vec3(pUv, pLay));
  #ifdef PROP_CUTOUT
    { vec2 fx = dFdx(vPuv) * 512.0, fy = dFdy(vPuv) * 512.0; float lod = 0.5 * log2(max(max(dot(fx, fx), dot(fy, fy)), 1e-4));
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (pTex.a < mix(0.42, 0.06 + 0.5 * ign, smoothstep(0.8, 2.6, lod))) discard; }
  #endif
  vec4 pN = texture2D(uNoise, (vPo.xz + vPo.yy * vec2(0.63, 0.77)) * 0.31), pN2 = texture2D(uNoise, (vPo.zx + vPo.yy * vec2(0.81, 0.42)) * 1.9);
  vec3 pAlb = vColor.rgb * vColor.rgb * mix(vec3(1.0), vPinst.rgb, vPfx.x) * pTex.rgb * 2.0;
  pAlb *= 0.88 + 0.24 * pN.r; pAO = vColor.a;
  float pGr = smoothstep(0.0, 0.5, vPfx.z * 1.5 - pN2.r * 0.62 - pN.a * 0.30 + 0.06 * (1.0 - pAO)) * step(0.004, vPfx.z);
  pAlb = mix(pAlb, vec3(0.115, 0.085, 0.052) * (0.75 + 0.5 * pN2.b), pGr * 0.93);
  diffuseColor.rgb = pAlb;
`;
const ROUGH = /* glsl */`
  float roughnessFactor = clamp(vPmat.y + (pN2.r - 0.5) * 0.16 * step(0.08, vPmat.y), 0.03, 1.0); roughnessFactor = mix(roughnessFactor, 0.95, pGr);
`;
const METAL = /* glsl */`
  float metalnessFactor = vPmat.z * (1.0 - pGr); { float ru = pLay == ${L.galv}.0 ? smoothstep(0.02, 0.16, (pTex.r - pTex.b) / max(pTex.r, 0.02)) : 0.0;
    metalnessFactor *= 1.0 - ru; roughnessFactor = mix(roughnessFactor, 0.95, ru); }
`;
const NORMAL = /* glsl */`
  #ifdef PROP_CUTOUT
    normal = normalize(vNormal); if (dot(normal, vViewPosition) < 0.0) normal = -normal; // thin things show us the side we look at, whichever way round they were modelled
  #endif
  vec3 pGeoN = inverseTransformDirection(normal, viewMatrix);
  #ifdef PROP_BUMP
  { float k = PROP_DEPTH[int(pLay)]; if (k > 0.0) { vec2 dx = dFdx(pUv), dy = dFdy(pUv); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    float foot = max(length(px), length(py)); k *= clamp(0.03 / max(foot, 0.0005) * 0.5, 0.0, 1.0);
      float h = pTex.a, hx = (texture(uAtlas, vec3(pUv + dx, pLay)).a - h) * k, hy = (texture(uAtlas, vec3(pUv + dy, pLay)).a - h) * k;
        vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection; vec3 g = sign(det) * (hx * r1 + hy * r2);
        normal = normalize(abs(det) * normal - g); } }
  #endif
  vec3 pWN = inverseTransformDirection(normal, viewMatrix);
  #ifndef PROP_INDOOR
  { float open = 1.0 - vPfx.y, wet = uWeather.y * open * (0.35 + 0.65 * smoothstep(-0.2, 0.8, pGeoN.y));
    float por = smoothstep(0.35, 0.8, roughnessFactor) * (1.0 - metalnessFactor);
    diffuseColor.rgb *= 1.0 - 0.42 * wet * por;
      roughnessFactor = mix(roughnessFactor, max(0.07, roughnessFactor * 0.34), wet * (0.55 + 0.45 * smoothstep(0.45, 0.62, pN.r)));
    pSnow = uWeather.x > 0.01 ? snowOn(normalize(pGeoN + (pWN - pGeoN) * 0.5), vPw) * open : 0.0; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), pSnow);
      roughnessFactor = mix(roughnessFactor, 0.82, pSnow); metalnessFactor *= 1.0 - pSnow; }
  #endif
`;
const AO = /* glsl */`
  reflectedLight.indirectDiffuse *= pAO; reflectedLight.directDiffuse *= mix(1.0, pAO, 0.25);
  { vec3 V = normalize(vViewPosition), Rw = inverseTransformDirection(reflect(-V, normal), viewMatrix);
    vec3 spec = EnvironmentBRDF(normal, V, material.specularColor, material.specularF90, material.roughness);
    reflectedLight.indirectSpecular += propEnv(Rw, material.roughness) * spec * mix(1.0, pAO, 0.8) * (1.0 - 0.75 * pow(material.roughness, 3.0)); }
  #ifndef PROP_INDOOR
  if (vPfx.w > 0.004) { float back = max(-dot(pWN, uSunDir.xyz), 0.0), through = 0.30 * back + 0.05;
    reflectedLight.directDiffuse += diffuseColor.rgb * sqrt(diffuseColor.rgb) * uSunCol.rgb * uSunCol.w * 0.31831 * through * vPfx.w * pAO * (1.0 - pSnow); }
  #endif
`;

/**
 * The one prop material. variant: '' solid, 'cutout' for the see-through sign layer (nets, foliage), 'indoor' for the trophy room.
 * Per-instance data in a BatchedMesh comes through its colour texture: rgb = paint tint (only where the kit marked it), a = lamp power.
 */
const cache = {};
export function propMaterial(G, variant = '') {
  const key = variant || 'solid'; if (cache[key]) return cache[key];
  const indoor = variant.includes('indoor'), cut = variant.includes('cutout'),
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: cut ? THREE.DoubleSide : THREE.FrontSide });
  if (indoor) m.fog = false;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAtlas = { value: propTextures(G) }; s.uniforms.uNoise = { value: noiseTexture(G) }; m.userData.shader = s;
    const defs = (G.quality.tier === 'low' ? '' : '#define PROP_BUMP\n') + (cut ? '#define PROP_CUTOUT\n' : '') + (indoor ? '#define PROP_INDOOR\n' : '');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_GLOBALS + GLSL_SHARED).replace('#include <batching_pars_vertex>',
      '#include <batching_pars_vertex>\n' + VERT_PARS)
      .replace('#include <color_vertex>', `vColor = color; vPuv = uv; float lamp = min(aMat.w * 2.0, 1.0) * step(aMat.w, 0.502); vPmat = vec4(aMat.xyz, lamp * lamp);
        vPfx = aFx; vPo = position;
        #ifdef USE_BATCHING_COLOR
          vPinst = propInst(getIndirectIndex(gl_DrawID));
        #else
          vPinst = vec4(1.0);
        #endif`)
      .replace('#include <project_vertex>', `{ vec4 q = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
          q = batchingMatrix * q;
        #endif
        q = modelMatrix * q; float fl = max(aMat.w - 0.502, 0.0) * 2.0; if (fl > 0.0) { vec2 w = windSway(q.xyz * vec3(2.5, 1.0, 2.5)) * fl; q.xz += w * 0.45;
          q.y -= dot(w, w) * 0.2; } vPw = q.xyz; }
        vec4 mvPosition = viewMatrix * vec4(vPw, 1.0); gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', defs + '#include <common>').replace('#include <lights_physical_pars_fragment>',
      '#include <lights_physical_pars_fragment>\n#ifndef USE_FOG\n' + GLSL_GLOBALS + '\n#endif\n' + GLSL_SHARED + FRAG_PARS)
      .replace('#include <color_fragment>', COLOR).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <metalnessmap_fragment>',
        METAL).replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', /* glsl */`{
        vec3 em = vPmat.z > 0.97 && vPmat.y < 0.07 ? vec3(0.34, 0.165, 0.052) * (0.55 + 0.9 * pN.r) : vColor.rgb * vColor.rgb * mix(vec3(1.0), vPinst.rgb, vPfx.x) * pTex.rgb * 2.0;
        #ifndef PROP_INDOOR
          if (pLay == ${L.canvas}.0 || pLay == ${L.nylon}.0) em *= vec3(1.0, 0.58, 0.26); // lamplight coming through cloth
        #endif
        totalEmissiveRadiance += em * vPmat.w * vPinst.a * 14.0; }`).replace('#include <aomap_fragment>', AO);
  };
  m.customProgramCacheKey = () => 'hobhprop' + variant + (G.quality.tier === 'low' ? 'L' : 'H'); return (cache[key] = m);
}
/** Tier changed: repaint at the right size and recompile. After the graphics context was lost, paint everything again. */
export function refreshMaterials(G, lost = false) {
  if (lost) atlas.S = 0;
  for (const k in cache) { const m = cache[k]; if (m.userData.shader) m.userData.shader.uniforms.uAtlas.value = propTextures(G); m.needsUpdate = true; }
}
