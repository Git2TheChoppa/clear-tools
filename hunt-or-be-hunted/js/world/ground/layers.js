// Ground surface textures, painted on the GPU, one per frame, right after the start. Each one is made the way the real thing is: a base of soil or stone, then
// thousands of needles, leaves, twigs and pebbles dropped on it and sorted by height. Everything tiles.
// Output: two texture arrays with one slice per layer.
//   detail  rgb = albedo / layer mean / 4, so the terrain shader can tint a layer with any seasonal colour; a = height 0..1
//   relief  rg = normal xy, b = roughness, a = ambient occlusion
import * as THREE from 'three';
import { RNG } from '../../core/math.js';
import { createPass } from './pass.js';

/** Slice order. tile = metres one repeat covers, amp = metres from height 0 to 1, soft = share of the relief that shows (leaves lie flat),
 *  mean = average height, roughness and openness of the finished layer in bytes: what stands in for it until it is painted. */
export const LAYERS = [
  { id: 'needles', tile: 1.5, amp: 0.028, mean: [77, 232, 200] },
  { id: 'moss', tile: 1.3, amp: 0.075, mean: [154, 228, 172] },
  { id: 'litter', tile: 1.7, amp: 0.034, soft: 0.5, mean: [139, 179, 222] },
  { id: 'gold', tile: 1.7, amp: 0.026, soft: 0.5, mean: [84, 195, 226] },
  { id: 'thatch', tile: 1.9, amp: 0.034, soft: 0.75, mean: [70, 233, 218] },
  { id: 'gravel', tile: 1.6, amp: 0.022, mean: [49, 230, 242] },
  { id: 'mud', tile: 2.6, amp: 0.06, mean: [92, 146, 246] },
  { id: 'sand', tile: 2.1, amp: 0.018, mean: [107, 242, 246] },
  { id: 'pebble', tile: 1.9, amp: 0.06, mean: [62, 198, 222] },
  { id: 'granite', tile: 3.6, amp: 0.07, mean: [140, 192, 240] },
  { id: 'ash', tile: 1.8, amp: 0.03, mean: [48, 241, 248] },
  { id: 'snow', tile: 2.6, amp: 0.03, mean: [128, 209, 250] },
];
export const LAYER = Object.fromEntries(LAYERS.map((l, i) => [l.id, i]));

// One tile of raw noise, computed once and read by every layer: r soft fbm, g finer fbm, b distance to the nearest cell centre, a distance to the cell border.
const NOISE_FRAG = /* glsl */`
varying vec2 vUv;
float hash(ivec2 p, int s){ uvec3 q = uvec3(uint(p.x), uint(p.y), uint(s)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; return float(n >> 8) / 16777215.0; }
ivec2 wrap(ivec2 p, int n){ return ivec2((p.x % n + n) % n, (p.y % n + n) % n); }
vec2 grad(ivec2 p, int s){ return vec2(hash(p, s), hash(p, s + 91)) * 2.0 - 1.0; }
float gnoise(vec2 uv, int n, int s){ vec2 p = uv * float(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float a = dot(grad(wrap(i, n), s), f), b = dot(grad(wrap(i + ivec2(1,0), n), s), f - vec2(1,0)), c = dot(grad(wrap(i + ivec2(0,1), n), s), f - vec2(0,1)), d = dot(grad(wrap(i + ivec2(1,1), n), s), f - vec2(1,1));
  return 0.72 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
float fbm(vec2 uv, int n, int s){ float a = 0.52, r = 0.0; for (int i = 0; i < 5; i++) { r += a * gnoise(uv, n, s + i * 17); a *= 0.52; n *= 2; } return clamp(0.5 + r * 1.35, 0.0, 1.0); }
void main(){
  float A = fbm(vUv, 4, 3), B = fbm(vUv, 22, 40); const int n = 9; vec2 p = (vUv + vec2(B - 0.5, 0.5 - B) * 0.02) * float(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p), near = vec2(0.0); float best = 9.0, edge = 9.0; ivec2 at = ivec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = ivec2(x, y), c = wrap(i + o, n); vec2 d = vec2(o) + vec2(hash(c, 60), hash(c, 67)) - f; float l = dot(d, d); if (l < best) { best = l; near = d; at = o; } }
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = at + ivec2(x, y), c = wrap(i + o, n); vec2 d = vec2(o) + vec2(hash(c, 60), hash(c, 67)) - f; if (dot(d - near, d - near) > 1e-5) edge = min(edge, dot(0.5 * (d + near), normalize(d - near))); }
  gl_FragColor = vec4(A, B, sqrt(best), edge);
}`;

// Height of the bare base. Shared by the base pass and by the stamps, which rest on it. n = the noise tile.
const BASE_H = /* glsl */`
uniform sampler2D tNoise; uniform int uL;
float baseHeight(vec4 n){
  if (uL == 1) return 0.50 * sqrt(max(0.0, 1.0 - n.b * n.b * 1.25)) + 0.14 * n.r;
  if (uL == 3) return 0.0;
  if (uL == 6) return 0.14 + 0.52 * n.r * n.r + 0.30 * (1.0 - smoothstep(0.05, 0.75, n.b)) * n.g;
  return 0.20 * n.r + 0.10 * n.g;
}`;
const GRAIN = /* glsl */`float grain(ivec2 p, int s){ uvec3 q = uvec3(uint(p.x), uint(p.y), uint(s)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; return float(n >> 8) / 16777215.0; }`;

const BASE_FRAG = /* glsl */`
layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oShape; in vec2 vUv;
${BASE_H}${GRAIN}
void main(){
  vec2 uv = vUv; int L = uL; vec4 n = textureLod(tNoise, uv, 0.0), f = textureLod(tNoise, uv * 5.0 + 0.31, 0.0); ivec2 px = ivec2(gl_FragCoord.xy); float A = n.r, B = n.g, g = grain(px, 5), g2 = grain(px / 2, 6);
  float h = baseHeight(n), rough = 0.95, m = 1.0; vec3 c;
  if (L == 0) c = mix(vec3(0.020, 0.014, 0.009), vec3(0.085, 0.056, 0.034), B * 0.75 + g * 0.25);
  else if (L == 1) c = mix(vec3(0.010, 0.012, 0.004), vec3(0.030, 0.034, 0.009), B);
  else if (L == 2) c = mix(vec3(0.018, 0.012, 0.007), vec3(0.070, 0.043, 0.020), B * 0.8 + g * 0.2);
  else if (L == 3) { c = vec3(0.0); m = 0.0; }
  else if (L == 4) c = mix(vec3(0.028, 0.020, 0.011), vec3(0.090, 0.063, 0.034), B * 0.7 + g * 0.3);
  else if (L == 5) { c = mix(vec3(0.125, 0.108, 0.088), vec3(0.27, 0.235, 0.19), 0.35 * A + 0.35 * f.g + 0.3 * g); h = 0.16 * A + 0.10 * f.g + 0.05 * g; }
  else if (L == 6) { float low = 1.0 - smoothstep(0.16, 0.34, h); c = mix(vec3(0.034, 0.025, 0.016), vec3(0.075, 0.055, 0.036), B * 0.8 + g * 0.2) * mix(1.0, 0.62, low); rough = mix(0.62, 0.30, low); h = max(h, 0.17) + 0.02 * g2; }
  else if (L == 7) { float rp = sin((uv.y * 19.0 + (A - 0.5) * 3.4 + (f.r - 0.5) * 0.5) * 6.2831853), k = smoothstep(0.38, 0.62, textureLod(tNoise, uv + 0.37, 0.0).r); h = 0.42 + 0.17 * rp * k + 0.22 * (A - 0.5) + 0.10 * (g2 - 0.5);
    c = vec3(0.40, 0.33, 0.24) * (0.80 + 0.24 * B + 0.22 * g); c = mix(c, vec3(0.10, 0.085, 0.075), step(0.965, g)); c = mix(c, vec3(0.62, 0.58, 0.52), step(g2, 0.03)); }
  else if (L == 8) c = mix(vec3(0.055, 0.044, 0.034), vec3(0.19, 0.155, 0.115), 0.4 * B + 0.6 * g);
  else if (L == 9) {                                      // granite: slabs with stepped edges, long joints, crystals, crusts of lichen
    vec4 w = textureLod(tNoise, uv + 0.5, 0.0); float slab = A * 5.0, st = (floor(slab) + smoothstep(0.35, 0.5, fract(slab))) / 5.0, lip = smoothstep(0.30, 0.42, fract(slab)) * (1.0 - smoothstep(0.42, 0.62, fract(slab)));
    float joint = min(abs(fract(uv.x * 2.0 - uv.y + (w.r - 0.5) * 0.42) - 0.5), 0.8 * abs(fract(uv.x + uv.y * 2.0 + (n.r - 0.5) * 0.55 + 0.2) - 0.5)) + (f.g - 0.5) * 0.02; float crack = (1.0 - smoothstep(0.004, 0.017, joint)) * smoothstep(0.40, 0.52, w.r + 0.10);
    h = 0.12 + 0.52 * st + 0.18 * B + 0.10 * f.g + 0.05 * g2; h = mix(h, h * 0.45, crack);
    c = mix(vec3(0.30, 0.29, 0.275), vec3(0.37, 0.29, 0.245), smoothstep(0.42, 0.62, w.r) * 0.8) * (0.62 + 0.40 * B + 0.30 * f.g); c = mix(c, vec3(0.64, 0.62, 0.59), step(0.82, g2) * 0.5); c = mix(c, vec3(0.040, 0.040, 0.045), step(g2, 0.17) * 0.7); c *= 1.0 - 0.45 * lip; c = mix(c, vec3(0.035, 0.032, 0.026), crack * 0.9);
    vec4 q = textureLod(tNoise, uv * 2.0 + (f.rg - 0.5) * 0.055 + 0.13, 0.0), q2 = textureLod(tNoise, uv * 4.0 - (f.gr - 0.5) * 0.06 + 0.57, 0.0); float grove = smoothstep(0.46, 0.66, w.r * 0.7 + f.r * 0.3), pale = smoothstep(0.03, 0.09, q.a * 0.5 + (w.g - 0.66) * 0.8 + (grove - 0.5) * 0.22 - (g2 - 0.5) * 0.05), dark = smoothstep(0.04, 0.12, q2.a * 0.45 + (n.g - 0.74) * 0.9 + (0.45 - grove) * 0.20 - (g2 - 0.5) * 0.06);
    vec3 lp = mix(vec3(0.30, 0.325, 0.23), vec3(0.42, 0.43, 0.37), f.g) * (0.72 + 0.5 * g2); c = mix(c, lp, pale * 0.85); c = mix(c, vec3(0.075, 0.074, 0.068) * (0.7 + 0.8 * g2), dark * 0.62); c = mix(c, vec3(0.42, 0.20, 0.04), smoothstep(0.80, 0.84, f.r + (g2 - 0.5) * 0.06) * 0.8); h += 0.035 * (pale + dark) * (0.5 + g2); rough = mix(0.70, 0.95, max(pale, dark)); }
  else if (L == 10) { float a = smoothstep(0.34, 0.78, A * 0.45 + f.g * 0.35 + B * 0.25); c = mix(vec3(0.020, 0.018, 0.016) * (0.75 + 0.6 * g2), vec3(0.070, 0.064, 0.058) * (0.85 + 0.25 * g), a * a); h += 0.08 * a; }
  else { h = 0.5 + 0.42 * (A - 0.5) + 0.18 * (B - 0.5) + 0.07 * (g2 - 0.5); c = vec3(0.5) * (0.965 + 0.07 * g2); rough = 0.72 + 0.2 * g; }
  oColor = vec4(c * m, m); oShape = vec4(h, rough, 0.0, 1.0); gl_FragDepth = 1.0 - clamp(h, 0.0, 1.0) * 0.98;
}`;

const STAMP_VERT = /* glsl */`
in vec4 iPose, iForm, iTint; out vec2 vQ; out float vH; flat out vec4 vForm, vTint;
${BASE_H}
void main(){ vQ = position.xy; vForm = iForm; vTint = iTint; vH = iForm.z + baseHeight(textureLod(tNoise, iPose.xy, 0.0));
  float s = sin(iPose.z), o = cos(iPose.z); vec2 e = position.xy * vec2(iPose.w, iForm.x); gl_Position = vec4((iPose.xy + vec2(e.x * o - e.y * s, e.x * s + e.y * o)) * 2.0 - 1.0, 0.0, 1.0); }`;
// Shapes. q is -1..1 across the stamp with x along its length, p is a per-stamp shape parameter, k a random number.
const STAMP_FRAG = /* glsl */`
layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oShape; in vec2 vQ; in float vH; flat in vec4 vForm, vTint; uniform int uKind; uniform sampler2D tNoise;
void main(){
  vec2 q = vQ; float p = vForm.y, k = vTint.a, h = 0.0, rough = 0.85; vec3 c = vTint.rgb;
  if (uKind == 0) {                                       // birch or aspen leaf: stem, toothed blade, veins, a curl
    float s = (q.x * 0.5 + 0.5 - 0.16) / 0.84, ay = abs(q.y); if (s < 0.0) { if (ay > 0.045) discard; h = 0.35; c *= 0.55; }
    else { float w = pow(s, 0.42) * pow(max(1.0 - s, 0.0), 0.82) * 1.86; w *= 1.0 - 0.13 * abs(fract(s * 11.0) * 2.0 - 1.0); if (ay > w) discard;
      float rib = 1.0 - smoothstep(0.010, 0.035, ay), vein = smoothstep(0.40, 0.48, abs(fract((s - ay * 0.42) * 6.5) - 0.5)) * step(ay, w * 0.93), r = ay / max(w, 0.05);
      h = 0.45 + (r * r - 0.4) * 0.42 * (p * 2.0 - 1.0) + (s - 0.5) * 0.4 * (fract(k * 7.0) - 0.5) - 0.07 * vein - 0.12 * rib;
      float blot = textureLod(tNoise, q * 0.16 + k, 0.0).g; c *= 0.72 + 0.56 * blot; c = mix(c, c * vec3(0.52, 0.40, 0.42), smoothstep(0.72, 1.0, r + (blot - 0.5) * 0.9) * (0.35 + 0.6 * fract(k * 3.0))); c = mix(c, c * vec3(1.25, 1.22, 1.3), max(rib, vein * 0.5)); c *= 1.0 - 0.75 * step(0.76, blot); c *= mix(0.34, 1.0, smoothstep(0.0, 0.5, vForm.z)); rough = 0.62; }
  } else if (uKind == 1 || uKind == 2) {                  // 1 needle or grass blade, 2 twig
    float y = q.y - p * (2.0 * q.x * q.x - 1.0), hw = 1.0 - abs(p), x4 = q.x * q.x; x4 *= x4; float w = uKind == 1 ? hw * (1.0 - x4) : hw * (0.80 + 0.20 * sin(q.x * 7.0 + k * 40.0)); float d = abs(y) / max(w, 0.01); if (d > 1.0) discard; h = sqrt(1.0 - d * d);
    if (uKind == 1) c *= 0.72 + 0.45 * h + 0.12 * q.x; else { float b = textureLod(tNoise, vec2(q.x * 0.5, q.y * 0.06) + k, 0.0).g; c *= 0.45 + 1.0 * b; c = mix(c, vec3(0.26, 0.28, 0.20), step(0.56, b) * step(0.55, fract(k * 5.0)) * 0.8); rough = 0.92; }
  } else if (uKind == 3) {                                // spruce cone
    float t = q.y / (1.0 - 0.28 * q.x), r = q.x * q.x + t * t; if (r > 1.0) discard; float dome = sqrt(1.0 - r), a = asin(clamp(t, -1.0, 1.0)) * 1.7; vec2 sc = fract(vec2(q.x * 4.6 + a, q.x * 4.6 - a)); float e = max(sc.x, sc.y); h = dome * 0.86 + 0.14 * e; c *= mix(0.25, 1.35, smoothstep(0.15, 0.95, e)); rough = 0.7;
  } else if (uKind == 4) {                                // stone: p = 0 river-rounded .. 1 crushed and angular
    float th = atan(q.y, q.x), R = 0.90 + (0.05 + 0.05 * p) * sin(2.0 * th + k * 31.0) + (0.02 + 0.06 * p) * sin(3.0 * th + k * 57.0) + 0.05 * p * sin(5.0 * th + k * 91.0); float r = length(q) / R; if (r > 1.0) discard; vec4 n = textureLod(tNoise, q * 0.13 + k, 0.0);
    h = pow(max(1.0 - pow(r, mix(2.6, 3.6, p)), 0.0), 0.55) * (0.80 + 0.28 * n.r); h = mix(h, min(h, 0.58 + 0.5 * dot(q, vec2(cos(k * 40.0), sin(k * 40.0)))), p * 0.7); float sp = textureLod(tNoise, q * 0.45 + k, 0.0).g; c *= 0.62 + 0.40 * n.r + 0.40 * sp; c = mix(c, c * 0.35, smoothstep(0.66, 0.70, sp) * 0.6); c = mix(c, vec3(0.5), smoothstep(0.32, 0.28, sp) * 0.35); c *= 0.72 + 0.28 * h; rough = 0.60 + 0.25 * p;
  } else {                                                // moss frond: a feather with paired leaflets, bright at the growing tip
    float t = q.x * 0.5 + 0.5, ay = abs(q.y), W = 1.28 * pow(t, 0.35) * pow(max(1.0 - t, 0.0), 0.55), lf = fract(t * 9.0 - ay * 1.5), leaflet = smoothstep(0.02, 0.22, lf) * (1.0 - smoothstep(0.62, 0.86, lf)); if (ay > 0.07 && (leaflet < 0.35 || ay > W * (0.70 + 0.30 * leaflet))) discard;
    h = 0.30 + 0.52 * sin(3.1416 * pow(t, 1.3)) + 0.18 * leaflet - 0.16 * ay; float tip = clamp(t * 0.75 + ay * 0.45, 0.0, 1.0); c *= mix(0.32, 1.45, tip * tip) * (0.8 + 0.3 * leaflet); c = mix(c, c * vec3(1.18, 1.05, 0.62), step(0.6, k) * 0.7);
  }
  h = vH + vForm.w * h; oColor = vec4(c, 1.0); oShape = vec4(h, rough, 0.0, 1.0); gl_FragDepth = 1.0 - clamp(h, 0.0, 1.0) * 0.98;
}`;

// Shrinks the painting to its final size and derives normals and occlusion from the height.
const RESOLVE_FRAG = /* glsl */`
uniform sampler2D tColor, tShape; uniform vec4 uK; uniform int uOut; varying vec2 vUv;
float H(vec2 o){ return textureLod(tShape, vUv + o * uK.x, 0.0).r; }
void main(){
  vec2 s = textureLod(tShape, vUv, 0.0).rg; float h = s.x;
  if (uOut == 0) { vec4 mean = textureLod(tColor, vec2(0.5), 20.0), c = textureLod(tColor, vUv, uK.w); vec3 k = mix(vec3(1.0), c.rgb / max(c.a, 1e-3) / (mean.rgb / max(mean.a, 1e-3)), step(0.02, c.a)); gl_FragColor = vec4(clamp(k * 0.25, 0.0, 1.0), clamp(h, 0.0, 1.0)); return; }
  vec2 n = vec2(H(vec2(-1.0, 0.0)) - H(vec2(1.0, 0.0)), H(vec2(0.0, -1.0)) - H(vec2(0.0, 1.0))) * uK.y; float ao = 0.0;
  for (int i = 0; i < 10; i++) { float a = float(i) * 2.39996, r = 1.6 + float(i) * 1.1; ao += clamp((H(vec2(cos(a), sin(a)) * r) - h) * uK.z / r, 0.0, 1.0); }
  vec3 N = normalize(vec3(n, 1.0)); gl_FragColor = vec4(N.xy * 0.5 + 0.5, s.y, clamp(1.0 - ao * 0.15, 0.0, 1.0));
}`;

// ---- what lies on each layer ----
const jitter = (R, c, v) => { const k = 1 + (R.next() - 0.5) * 2 * v; return c.map((x) => x * k * (1 + (R.next() - 0.5) * v * 0.5)); };
const STRAW = [[0.25, 0.17, 0.085], [0.15, 0.078, 0.036], [0.08, 0.045, 0.026], [0.20, 0.125, 0.055]], DEAD = [[0.21, 0.115, 0.042], [0.14, 0.073, 0.030], [0.095, 0.052, 0.026], [0.26, 0.155, 0.06], [0.17, 0.13, 0.085]];
const ROCKS = [[0.30, 0.29, 0.275], [0.20, 0.195, 0.19], [0.36, 0.30, 0.26], [0.12, 0.12, 0.125], [0.27, 0.24, 0.20], [0.46, 0.44, 0.41], [0.22, 0.17, 0.14]];
const LEAF = 0, BLADE = 1, TWIG = 2, CONE = 3, STONE = 4, FROND = 5;
/** Drops the stamps of one layer. Metres: l length, w width, lift above the base, t thickness; p shape parameter; c albedo. */
function scatter(id, R, drop) {
  const curved = (l, half, bend, o) => ({ l, w: (half * 2) / (1 - Math.abs(bend)), p: bend, ...o });   // the stamp is widened to hold the curve
  const twigs = (n, max = 0.2) => drop(TWIG, n, () => curved(R.range(0.05, max), R.range(0.002, 0.0045), R.range(-0.8, 0.8), { lift: R.range(0.002, 0.012), t: 0.009, c: jitter(R, R.pick([[0.13, 0.10, 0.075], [0.17, 0.145, 0.12], [0.085, 0.06, 0.042]]), 0.25) }));
  const needles = (n, lift = 0.008) => drop(BLADE, n, () => curved(R.range(0.018, 0.042), R.range(0.0013, 0.0019), R.range(-0.55, 0.55), { lift: R.next() * lift, t: 0.003, c: jitter(R, STRAW[[0, 0, 1, 1, 1, 1, 2, 2, 2, 3][R.int(0, 9)]], 0.3) }));
  const leaves = (n, tones, lift, lo = 0.042, hi = 0.072) => drop(LEAF, n, () => { const l = R.range(lo, hi); return { l, w: l * R.range(0.68, 0.86), p: R.next(), lift: R.next() * lift, t: R.range(0.004, 0.010), c: jitter(R, R.pick(tones), 0.24) }; });
  const stones = (n, lo, hi, ang, tones = ROCKS, k = 1) => drop(STONE, n, () => { const l = lo * Math.pow(hi / lo, R.next()); return { l, w: l * R.range(0.62, 0.95), p: ang * R.range(0.6, 1), lift: -l * 0.08, t: l * R.range(0.26, 0.36) * k, c: jitter(R, R.pick(tones), 0.2) }; });
  const blades = (n, lo, hi, tones) => drop(BLADE, n, () => curved(R.range(lo, hi), R.range(0.0014, 0.0024), R.sign() * R.range(0.2, 0.86), { lift: R.next() * 0.017, t: 0.004, c: jitter(R, R.pick(tones), 0.3) }));
  ({
    needles() { stones(110, 0.012, 0.038, 1, [[0.09, 0.06, 0.042], [0.12, 0.085, 0.06]], 0.4); needles(15000, 0.014); twigs(60); drop(CONE, 9, () => ({ l: R.range(0.045, 0.065), w: 0.025, lift: 0, t: 0.019, c: jitter(R, [0.17, 0.098, 0.052], 0.2) })); leaves(16, DEAD, 0.012); },
    moss() { drop(FROND, 6200, () => { const l = R.range(0.024, 0.048); return { l, w: l * R.range(0.38, 0.50), lift: R.next() * 0.013, t: 0.011, c: jitter(R, R.pick([[0.075, 0.088, 0.018], [0.058, 0.074, 0.018], [0.10, 0.10, 0.020], [0.044, 0.064, 0.020]]), 0.26) }; }); needles(240, 0.03); twigs(9, 0.13); },
    litter() { leaves(3600, DEAD, 0.024, 0.034, 0.072); twigs(44); needles(200, 0.024); },
    gold() { leaves(2700, [[0.62, 0.37, 0.032], [0.66, 0.42, 0.04], [0.56, 0.29, 0.026], [0.50, 0.42, 0.055], [0.46, 0.19, 0.03], [0.70, 0.47, 0.06]], 0.021, 0.032, 0.064); },
    thatch() { blades(3200, 0.08, 0.24, [[0.33, 0.25, 0.12], [0.24, 0.17, 0.075], [0.16, 0.11, 0.05], [0.40, 0.31, 0.16], [0.13, 0.13, 0.04], [0.10, 0.125, 0.03]]); leaves(14, DEAD, 0.018); twigs(5, 0.12); },
    gravel() { stones(5200, 0.008, 0.024, 1); stones(620, 0.022, 0.046, 0.9); needles(90, 0.012); },
    mud() { blades(150, 0.06, 0.18, [[0.10, 0.075, 0.04], [0.055, 0.04, 0.025]]); leaves(20, [[0.075, 0.045, 0.022], [0.05, 0.032, 0.018]], 0.03); stones(26, 0.012, 0.03, 0.6); twigs(8, 0.14); },
    sand() { stones(110, 0.007, 0.022, 0.2); stones(9, 0.025, 0.05, 0.1); needles(60, 0.004); twigs(5, 0.12); },
    pebble() { stones(3600, 0.012, 0.032, 0.3); stones(1000, 0.030, 0.070, 0.12); stones(170, 0.065, 0.13, 0.06); stones(18, 0.12, 0.20, 0.05); },
    ash() { stones(260, 0.010, 0.045, 1, [[0.012, 0.012, 0.013], [0.020, 0.019, 0.018], [0.034, 0.031, 0.029]], 0.9); drop(TWIG, 60, () => curved(R.range(0.04, 0.17), R.range(0.002, 0.005), R.range(-0.7, 0.7), { lift: 0.003, t: 0.010, c: jitter(R, [0.018, 0.017, 0.016], 0.3) })); needles(420, 0.008); },
  })[id]?.();
}

let kit = null;
/** Programs, raw noise and shapes, shared by all sizes until they are put away. */
function tools(G) {
  if (kit) return kit; const r = G.renderer, pass = createPass(r), wrap = { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const noise = new THREE.WebGLRenderTarget(512, 512, { ...wrap, depthBuffer: false }), mNoise = pass.material(NOISE_FRAG, {}); pass.draw(mNoise, noise); mNoise.dispose(); r.domElement.addEventListener('webglcontextlost', () => { kit = null; }, { once: true });
  const u = { uL: { value: 0 }, tNoise: { value: noise.texture } }, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), raw = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, blending: THREE.NoBlending, toneMapped: false, side: THREE.DoubleSide });
  const full = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
  const base = new THREE.Mesh(full, raw('out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', BASE_FRAG, u)); base.frustumCulled = false; scene.add(base);
  const mats = [0, 1, 2, 3, 4, 5].map((k) => raw(STAMP_VERT, STAMP_FRAG, { ...u, uKind: { value: k } })), resolve = pass.material(RESOLVE_FRAG, { tColor: { value: null }, tShape: { value: null }, uK: { value: new THREE.Vector4() }, uOut: { value: 0 } });
  return (kit = { pass, wrap, u, scene, cam, quad, mats, resolve, all: [noise, full, base.material, ...mats, resolve, pass] });
}
/** Frees them when the final set is painted. The next painter makes new ones. */
export function putToolsAway() { for (const t of kit?.all || []) t.dispose(); kit = null; }

/** Paints the layers at `size` pixels, one per step(). When `done`, `detail` and `relief` are finished, mipmapped array textures. */
export function layerPainter(G, size) {
  const r = G.renderer, { pass, wrap, u, scene, cam, quad, mats, resolve } = tools(G), S = size * 2;
  const paint = new THREE.WebGLRenderTarget(S, S, { ...wrap, count: 2 }); Object.assign(paint.textures[0], { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const target = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length, { depthBuffer: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(G.quality.aniso, r.capabilities.getMaxAnisotropy()) }); return t; };
  const detail = target(), relief = target(), todo = LAYERS.map((L, i) => i);
  const P = {
    size, detail: detail.texture, relief: relief.texture, done: false,
    step() {
      if (P.done) return; const li = todo.shift(), L = LAYERS[li], R = new RNG('ground ' + L.id), lists = mats.map(() => []); u.uL.value = li;
      scatter(L.id, R, (kind, n, make) => { for (let i = 0; i < n; i++) {
        const s = make(), hl = s.l / 2 / L.tile, hw = s.w / 2 / L.tile, reach = Math.hypot(hl, hw), x = R.next(), y = R.next(), a = R.next() * 6.2832, k = R.next();
        for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const X = x + dx, Y = y + dy; if (X > -reach && X < 1 + reach && Y > -reach && Y < 1 + reach) lists[kind].push(X, Y, a, hl, hw, s.p || 0, (s.lift || 0) / L.amp, s.t / L.amp, s.c[0], s.c[1], s.c[2], k); }   // repeat across the seams
      } });
      const drawn = lists.map((d, k) => { if (!d.length) return null; const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(d), 12); g.setAttribute('position', quad); g.setIndex([0, 1, 2, 0, 2, 3]); ['iPose', 'iForm', 'iTint'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = d.length / 12; const m = new THREE.Mesh(g, mats[k]); m.frustumCulled = false; scene.add(m); return m; });
      pass.render(scene, cam, paint); for (const m of drawn) if (m) { scene.remove(m); m.geometry.dispose(); }
      const texel = L.tile / size, k = L.soft || 1; resolve.uniforms.tColor.value = paint.textures[0]; resolve.uniforms.tShape.value = paint.textures[1]; resolve.uniforms.uK.value.set(1 / size, (k * L.amp) / (2 * texel), ((k * L.amp) / texel) * 0.9, 1); detail.texture.generateMipmaps = relief.texture.generateMipmaps = !todo.length;
      resolve.uniforms.uOut.value = 0; pass.draw(resolve, detail, li); resolve.uniforms.uOut.value = 1; pass.draw(resolve, relief, li);
      if (!todo.length) { P.done = true; paint.dispose(); }
    },
    dispose() { paint.dispose(); detail.dispose(); relief.dispose(); },
  };
  return P;
}
/** The layers as they look from far away, one texel each, to start with. */
export function flatLayers() {
  const make = (bytes) => { const t = new THREE.DataArrayTexture(new Uint8Array(LAYERS.flatMap(bytes)), 1, 1, LAYERS.length); t.needsUpdate = true; return t; }, detail = make((L) => [64, 64, 64, L.mean[0]]), relief = make((L) => [128, 128, L.mean[1], L.mean[2]]);
  return { size: 1, detail, relief, dispose() { detail.dispose(); relief.dispose(); } };
}
