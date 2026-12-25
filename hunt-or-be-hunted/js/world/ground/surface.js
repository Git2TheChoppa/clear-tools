// The look of the land. A MeshStandardMaterial whose colour, normal, roughness and occlusion come from the painted ground layers,
// laid over each other the way they would settle in nature: soil, needles, mud, moss, sand, stone, ash, gravel, fallen leaves, water, snow.
import * as THREE from 'three';
import { GLSL_GLOBALS, GLSL_SHARED } from '../../render/globals.js';
import { GLSL_PALETTE } from '../palette.js';
import { noiseTexture } from '../../render/noisetex.js';
import { WALLOWS, ROAD } from '../layout.js';
import { GLSL_PATCH } from './terrain.js';
import { MAP_UV } from './maps.js';
import { GLSL_SUNMAP, LEAF, lightLoop } from './sunmap.js';
import { LAYERS, LAYER } from './layers.js';

const glf = (x) => x.toFixed(4), v3 = (...c) => `vec3(${c.map(glf).join(', ')})`;
/** From the bottom up. [layer, bump strength]. */
const STACK = [['thatch', 0.8], ['needles', 1], ['litter', 1], ['mud', 1.1], ['moss', 1.1], ['sand', 1], ['pebble', 1.3], ['ash', 1], ['granite', 1.3], ['gravel', 1.1], ['gold', 1], ['snow', 0.5]], COUNT = STACK.length;
const AT = Object.fromEntries(STACK.map(([id], i) => [id.toUpperCase(), i]));
/** Light lost per metre in the tea-brown water of a boreal lake. */
const TEA = v3(0.42, 0.80, 1.55);

/** Sky seen in a mirror direction: the fog colour at the horizon, the dome overhead. Good enough for puddles and wet mud. */
export const GLSL_SKY = /* glsl */`
vec3 skyInMirror(vec3 r){ float up = clamp(r.y, 0.0, 1.0); vec3 hor = uFogCol.rgb + uFogSun.rgb * pow(max(dot(r, uSunDir.xyz), 0.0), max(uFogSun.w, 1.0)); return mix(hor, uSkyAmb.rgb * uSkyAmb.w * 0.27, 1.0 - exp(-up * 3.2)); }`;

/** The bank is uneven by a hand's breadth. Ground and water both reckon with it, so they agree on where the water ends and its edge wanders. */
export const GLSL_BANK = /* glsl */`
float bankRelief(vec4 mid, vec4 fine){ return 0.012 + 0.085 * smoothstep(0.34, 0.66, mid.r * 0.45 + fine.r * 0.55); }`;

/** Slopes of expanding rings where raindrops land. Metres in, gradient out. Needs h21. */
export const GLSL_RAIN = /* glsl */`
vec2 rainRings(vec2 p, float t, float rain){ vec2 s = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 3.1 : 4.7) + float(i) * 17.3, c = floor(q), f = fract(q) - 0.5; float k = h21(c + 3.7 * float(i)), T = t * 1.35 + k * 9.0, a = fract(T), live = step(h21(c + floor(T) * 1.31), rain * 0.85); vec2 o = (vec2(h21(c + floor(T)), h21(c * 1.7 - floor(T))) - 0.5) * 0.45, d = f - o; float r = length(d), w = (r - a * 0.46) * 22.0; s += live * d / max(r, 0.02) * sin(clamp(w, -3.14159, 3.14159)) * (1.0 - a) * (1.0 - a) * smoothstep(0.5, 0.36, r); } return s; }`;

const FRAG_HEAD = /* glsl */`
#ifndef USE_FOG
${GLSL_GLOBALS}
varying vec3 vFogWP;
#endif
uniform sampler2D tMacro, tLines, tMaskA, tMaskB, tCanopy, tNoise; uniform highp sampler2DArray tDetail, tRelief; uniform vec4 uWallow[${WALLOWS.length}]; uniform vec4 uGround;
${GLSL_SHARED}${GLSL_PALETTE}${MAP_UV}${GLSL_SKY}${GLSL_SUNMAP}${GLSL_RAIN}${GLSL_BANK}
${Object.entries(AT).map(([k, i]) => `#define ${k} ${i}`).join('\n')}
const vec3 LAY[${COUNT}] = vec3[${COUNT}](${STACK.map(([id, bump]) => v3(LAYER[id], 1 / LAYERS[LAYER[id]].tile, bump)).join(', ')});   // texture slice, repeats per metre, bump
// One painted layer. Two shifted copies of the tile swap over a slow noise, so the repeat never shows. d = colour and height, r = normal, roughness, occlusion.
void tap(float id, vec2 uv, vec2 dx, vec2 dy, float pick, float rag, out vec4 d, out vec4 r){
  float l = pick * 7.0 + id * 1.37, i = floor(l), f = l - i; vec2 a = fract(vec2(0.7549, 0.5698) * (i + 3.0) + id * 0.317), b = fract(vec2(0.7549, 0.5698) * (i + 4.0) + id * 0.317);
#ifdef RICH
  float w = smoothstep(0.24, 0.76, f + (rag - 0.5) * 0.2); vec3 A = vec3(uv + a, id), B = vec3(uv + b, id); if (w >= 1.0) A = B; d = textureGrad(tDetail, A, dx, dy); r = textureGrad(tRelief, A, dx, dy);
  if (w > 0.0 && w < 1.0) { vec4 e = textureGrad(tDetail, B, dx, dy); w = smoothstep(0.35, 0.65, w + (e.a - d.a) * 0.6); r = mix(r, textureGrad(tRelief, B, dx, dy), w); d = mix(d, e, w); }
#else
  vec3 A = vec3(uv + (f + (rag - 0.5) * 0.5 < 0.5 ? a : b), id); d = textureGrad(tDetail, A, dx, dy); r = textureGrad(tRelief, A, dx, dy);
#endif
}
`;

const FRAG_MAIN = /* glsl */`
vec3 gN, gTint = vec3(1.0), gGlow = vec3(0.0); float gRough, gAO, gFilm = 0.0, gShade, gShine = 1.0; vec2 gSun;
{
  vec3 wp = vFogWP; vec2 p = wp.xz, pX = dFdx(p), pY = dFdy(p); vec3 wX = dFdx(wp), wY = dFdy(wp); float dist = distance(cameraPosition, wp), near = 1.0 - smoothstep(8.0, 45.0, dist); vec3 V = (cameraPosition - wp) / max(dist, 1e-3);
  vec4 big = texture2D(tNoise, p * 0.0137), mid = texture2D(tNoise, p * 0.071 + 0.37), fine = texture2D(tNoise, p * 0.43 + 0.11); float pick = fract(mid.r * 1.9 + big.r), n1 = mid.r - 0.5, n2 = fine.r - 0.5, rough = n1 + n2 * 0.55;
  vec4 mac = texture2D(tMacro, MAP_UV(p)), line = texture2D(tLines, MAP_UV(p)); vec2 mp = MAP_UV(p + (mid.rg - 0.5) * 3.4 + (fine.ra - 0.5) * 1.1); vec4 A = texture2D(tMaskA, mp), B = texture2D(tMaskB, mp), C = texture2D(tCanopy, mp);
  vec3 N0 = normalize(vec3(mac.x, sqrt(max(0.05, 1.0 - dot(mac.xy, mac.xy))), mac.y)), Tn = normalize(vec3(N0.y, -N0.x, 0.0)), Bn = normalize(vec3(0.0, -N0.z, N0.y));
  float hollow = mac.w, shore = line.g, above = wp.y - mac.z + bankRelief(mid, fine), depth = max(0.0, -above), dry = step(0.0, above), autumn = uSeason.x, wetAll = uWeather.y, cover = uWeather.x; gShade = clamp(C.r + C.g * dot(uSeason, vec4(${LEAF.join(', ')})), 0.0, 1.0); gSun = sunReach(wp);

  // ---- how much of each layer lies here ----
  float amt[${COUNT}]; vec3 tint[${COUNT}]; for (int i = 0; i < ${COUNT}; i++) { amt[i] = 0.0; tint[i] = vec3(1.0); }
  // soil and thatch under the grass; past the reach of real blades it takes on their colour
  float farGrass = smoothstep(uGround.x * 0.4, uGround.x * 0.95, dist) * smoothstep(0.1, 0.5, A.b); amt[THATCH] = 1.0; tint[THATCH] = mix(mix(${v3(0.085, 0.062, 0.036)}, grassTint(p, 0.12), 0.55), grassTint(p, 0.55), farGrass);
  // forest floor
  float conifer = max(A.r * (1.0 - A.g), C.r * 0.95), leafy = max(A.r * A.g, C.g * 0.9); amt[NEEDLES] = smoothstep(0.08, 0.58, conifer + rough * 0.45); tint[NEEDLES] = palNeedles() * mix(0.95, 1.65, big.b * 0.5 + fine.a * 0.5); amt[LITTER] = smoothstep(0.08, 0.58, leafy + rough * 0.45); tint[LITTER] = palLitter() * mix(0.9, 1.35, mid.b);
  // wet ground: peat, silt, wallows
  float pit = 0.0; for (int i = 0; i < ${WALLOWS.length}; i++) { vec4 w = uWallow[i]; pit = max(pit, 1.0 - smoothstep(0.74, 1.06, distance(p, w.xy) / w.z + rough * 0.35)); }
  float bog = B.r * smoothstep(1.4, 0.2, above), silt = smoothstep(0.05, -0.12, above), mud = max(max(pit, silt), smoothstep(0.42, 0.85, B.r * 0.75 + hollow * 0.35 + rough * 0.8 + 0.10) * smoothstep(0.35, 0.6, B.r)) * (1.0 - B.b); amt[MUD] = mud; tint[MUD] = ${v3(0.066, 0.049, 0.034)} * mix(1.0, 1.15, silt);
  // moss: cushions that thicken into carpets, rust and wine red out on the bog
  amt[MOSS] = smoothstep(0.38, 0.72, mid.r + n2 * 0.62 + hollow * 0.10 + bog * 0.16 + (big.a - 0.4) * 0.35) * smoothstep(0.12, 0.55, conifer + leafy * 0.35 + bog) * (1.0 - B.b) * (1.0 - pit) * smoothstep(-0.02, 0.22, above); tint[MOSS] = mix(palMoss() * mix(0.70, 1.35, fine.r), mix(${v3(0.13, 0.052, 0.022)}, ${v3(0.15, 0.10, 0.035)}, fine.a), bog * smoothstep(0.45, 0.62, big.r) * (0.45 + 0.4 * autumn));
  // beach and lake bed
  amt[SAND] = max(smoothstep(0.30, 0.62, B.a + rough * 0.4), 0.85 * smoothstep(1.5, 0.3, abs(shore - 0.2) + rough)) * smoothstep(-2.4, -0.7, above) * (1.0 - bog * 0.6); tint[SAND] = ${v3(0.33, 0.265, 0.185)} * mix(0.85, 1.1, mid.b); amt[PEBBLE] = smoothstep(0.25, 0.75, line.b + rough * 0.7) * smoothstep(5.5, 2.5, shore + n1 * 3.0) * 0.94; tint[PEBBLE] = ${v3(0.185, 0.170, 0.150)};
  // the burn, greening over in spring
  float ash = smoothstep(0.18, 0.5, B.b + rough * 0.6) * smoothstep(0.05, 0.4, above), tuft = texture2D(tNoise, p * 1.31 + 0.7).r, shoots = smoothstep(0.56, 0.74, tuft + n1 * 0.45) * (uSeason.z + 0.7 * uSeason.w); amt[ASH] = ash * mix(0.98, 0.72, fine.a); tint[ASH] = mix(mix(mix(${v3(0.030, 0.0275, 0.025)}, ${v3(0.052, 0.031, 0.020)}, smoothstep(0.5, 0.7, big.a)), ${v3(0.092, 0.088, 0.082)}, smoothstep(0.42, 0.88, mid.b * 0.45 + big.r * 0.3 + fine.r * 0.25)), mix(palMoss(), grassTint(p, 0.6), 0.5) * 0.9, shoots * 0.6);
  // granite wherever soil cannot hold
  float crag = texture2D(tNoise, p * 0.041).a; amt[GRANITE] = smoothstep(0.34, 0.74, A.a + n1 * 0.34 + (big.r - 0.5) * 0.3 + n2 * 0.06) * smoothstep(-0.6, 0.3, above); tint[GRANITE] = ${v3(0.200, 0.190, 0.176)} * mix(0.75, 1.2, big.r) * mix(0.55, 1.15, smoothstep(0.1, 0.6, crag)) * mix(1.0, 0.72, wetAll) * mix(1.0, 0.58, smoothstep(50.0, 220.0, dist)) * mix(1.0, 0.5, ash); bool side = N0.y + n2 * 0.25 < 0.55; amt[MOSS] *= 1.0 - amt[GRANITE] * 0.5;
  // the road: two packed ruts, a weedy crown, loose stone at the edges
  float rd = abs(line.r + n2 * 0.25), road = 1.0 - smoothstep(${glf(ROAD.w - 0.9)}, ${glf(ROAD.w + 1.3)}, rd + rough * 1.6), rut = exp(-pow((rd - 1.02) / 0.36, 2.0)) * road; amt[GRAVEL] = road * (1.0 - 0.80 * smoothstep(0.62, 0.22, rd) * smoothstep(0.26, 0.52, mid.r + n2 * 0.5)); tint[GRAVEL] = ${v3(0.200, 0.168, 0.130)} * mix(0.86, 1.1, mid.b) * mix(1.0, 0.60, rut) * mix(0.94, 1.12, smoothstep(1.5, 2.3, rd));
  // birch leaves: a carpet under the crowns, strays far beyond, gone by winter
  float fall = autumn * smoothstep(-0.05, 0.12, above) * (1.0 - 0.75 * rut) * (1.0 - 0.75 * ash) * clamp(smoothstep(0.02, 0.85, C.g + A.r * A.g * 0.35 + rough * 0.4) * 0.92 + smoothstep(0.35, 0.9, A.g) * 0.10, 0.0, 0.92); amt[GOLD] = fall; tint[GOLD] = mix(palLitter() * 2.0, mix(palBirch(), palBirchAlt(), smoothstep(0.62, 0.80, big.r) * 0.6) * 0.72, 0.35 + 0.65 * smoothstep(0.15, 0.6, fall));
  // snow: thin under spruces, gone from the water's edge, steep rock and wheel tracks. Half a cover means patches in the hollows, not a thin sheet
  float patches = 0.5 + n1 * 1.5 + n2 * 0.7 + hollow * 0.4 + (big.r - 0.5) * 0.6, thick = cover <= 0.0 ? 0.0 : dry * (mix((cover - 1.0 + patches) * 1.5, cover * 1.25, smoothstep(0.55, 0.95, cover)) - (C.r * 0.9 + C.g * 0.12) * (0.42 + 0.5 * rough) - 0.55 * C.a * C.r - smoothstep(0.75, 0.1, shore + n1 * 0.9) * mix(0.9, 1.1 * smoothstep(0.52, 0.66, mid.a + n2 * 0.4), uSeason.y) - smoothstep(0.10, 0.42, 1.0 - N0.y + (fine.a - 0.5) * 0.16) * 1.1 - pit * 0.35 - rut * 0.42 * (1.0 - 0.6 * uWeather.w)); amt[SNOW] = clamp(thick, 0.0, 1.0); float thaw = 1.0 - smoothstep(0.45, 0.92, cover); vec4 dirt = texture2D(tNoise, p * 1.7 + 0.23); tint[SNOW] = mix(${v3(0.86, 0.88, 0.92)}, ${v3(0.60, 0.605, 0.60)} * mix(0.72, 1.12, smoothstep(0.1, 0.9, thick + n2)), thaw) * (1.0 - 0.75 * max(thaw, 0.8 * C.r) * smoothstep(0.66, 0.74, dirt.b * 0.55 + dirt.r * 0.45 + n2 * 0.12));

  // ---- lay them down ---- the low parts of what is there fill first, so moss creeps between stones and leaves collect in dips
  vec3 c = vec3(0.0), n = vec3(0.0); float h = 0.0, r = 1.0, ao = 1.0, w = mix(0.75, 0.24, near), snow = 0.0, pool = 0.0, cushion = 0.0;
  for (int i = 0; i < ${COUNT}; i++) {
    if (amt[i] < 0.004 || (i < SNOW && amt[SNOW] > 0.995)) continue; vec3 L = LAY[i], T = Tn, Bt = Bn; vec2 q = p, dx = pX, dy = pY; vec4 d, e;
    if (i == GRANITE && side) { if (abs(N0.x) > abs(N0.z)) { q = wp.zy; dx = wX.zy; dy = wY.zy; T = vec3(0.0, 0.0, 1.0); } else { q = wp.xy; dx = wX.xy; dy = wY.xy; T = vec3(1.0, 0.0, 0.0); } Bt = vec3(0.0, 1.0, 0.0); }
    if (i == MUD && pit > fine.r) { q *= 0.42; dx *= 0.42; dy *= 0.42; L.z *= 1.5; }
    tap(L.x, q * L.y, dx * L.y, dy * L.y, pick, fine.r, d, e); vec2 nt = (e.rg * 2.0 - 1.0) * L.z; vec3 cl = d.rgb * 4.0 * tint[i];
    // stone lies nearly level, or its pale raised plates would surface first like torn paper; the crack where soil meets it is always dark
    if (i == GRAVEL) { nt *= 1.0 - 0.55 * rut; d.a *= 1.0 - 0.5 * rut; } else if (i == GRANITE) { nt += (textureGrad(tRelief, vec3(q * L.y * 0.23 + 0.31, L.x), dx * L.y * 0.23, dy * L.y * 0.23).rg * 2.0 - 1.0) * 1.7; float g = mid.r * 0.58 + fine.r * 0.42 + (0.4 - d.a) * 0.45 + (N0.y - 0.7) * 0.35; cl *= mix(1.0, 0.55, smoothstep(0.34, 0.56, g)); cl = mix(cl, palMoss() * (0.5 + d.a), smoothstep(0.47, 0.70, g) * 0.85); d.a = 0.46 + d.a * 0.10; } else if (i == SNOW) d.a = 0.42 + d.a * 0.2;
    float k = i == SNOW ? mix(w, 0.9, thaw) : w, s = 0.5 + 0.5 * (h - d.a), t = i == 0 ? 1.0 : smoothstep(s - k * 0.5, s + k * 0.5, amt[i] * (1.0 + k) - k * 0.5); vec3 was = n; if (i == GOLD) t *= smoothstep(0.01, 0.10, d.a);   // nothing lies between the leaves
    c = mix(c, cl, t); if (i == GRANITE) c *= 1.0 - 2.2 * t * (1.0 - t);
    n = mix(n, T * nt.x + Bt * nt.y, t); h = mix(h, d.a, t); r = mix(r, e.b, t); ao = mix(ao, e.a, t); cushion = i == MOSS ? t : cushion * (1.0 - t); if (i == SNOW) { snow = t; n += was * 0.3 * t * (1.0 - smoothstep(0.7, 1.1, thick)); }
  }

  // moss grows in cushions up to an arm wide: its own cushions again, five times as large and without the fronds. Wheels press the road into two troughs
  if (cushion > 0.02 && dist < 90.0) { const float k = 0.150; vec3 q = vec3(mat2(0.8, 0.6, -0.6, 0.8) * p * k, LAY[MOSS].x); vec2 dx = pX * k + vec2(0.012, 0.0), dy = pY * k + vec2(0.0, 0.012), g = (textureGrad(tRelief, q, dx, dy).rg * 2.0 - 1.0) * mat2(0.8, 0.6, -0.6, 0.8); n += (Tn * g.x + Bn * g.y) * 1.5 * cushion; c *= mix(1.0, mix(0.50, 1.30, smoothstep(0.38, 0.78, textureGrad(tDetail, q, dx, dy).a)), cushion); }
  if (road > 0.05 && dist < 90.0) { vec2 g = vec2(texture2D(tLines, MAP_UV(p + vec2(0.5, 0.0))).r - line.r, texture2D(tLines, MAP_UV(p + vec2(0.0, 0.5))).r - line.r) * 2.0 * sign(line.r); n += vec3(g.x, 0.0, g.y) * (rd - 1.02) * rut * -0.9; }

  // ---- wet ---- a dark band along the shore, rain, puddles in ruts and hollows, pools in the wallows
  float damp = max(max(wetAll, smoothstep(0.26, 0.02, above + n2 * 0.12) * step(shore, 6.0)), max(max(pit, mud * 0.6), thaw * smoothstep(-0.9, 0.0, thick) * step(0.001, cover))) * (1.0 - snow); c *= mix(1.0, 0.56, max(damp - wetAll * 0.25, 0.0) * smoothstep(0.02, 0.3, c.r + 0.12)); r = mix(r, max(r * 0.55, min(r, 0.42)), damp);
  float level = max(max(pit * 0.44, wetAll * rut * smoothstep(0.35, 0.62, mid.r) * 0.75), wetAll * smoothstep(0.45, 0.95, hollow + n1 * 1.6) * smoothstep(0.95, 0.99, N0.y) * 0.40 * (1.0 - road * 0.7)) * dry * (1.0 - snow); if (level > 0.02) pool = smoothstep(level + 0.03, level - 0.05, h); gFilm = max(pool, damp * 0.25 * smoothstep(0.75, 0.3, r)); gShine = 1.0 - 0.55 * damp * (1.0 - pool);
  if (pool > 0.0) { c = mix(c, c * 0.45 + ${v3(0.007, 0.005, 0.003)}, pool); r = mix(r, 0.06, pool); ao = mix(ao, 1.0, pool); vec2 rr = uWeather.z > 0.01 ? rainRings(p, uClock.x, uWeather.z) * 0.22 * near : vec2(0.0); n = mix(n, vec3(rr.x, 0.0, rr.y), pool); }

  // ---- snow relief ---- long low drifts laid by the prevailing wind, and single crystals that happen to face the light
  if (snow > 0.0) {
    // the snow layer itself, blown up and drawn out along the wind: metre-long drifts, and hand-high ridges in the open
    const mat2 W = mat2(0.83, -0.55, 0.55, 0.83); float open_ = (1.0 - gShade * 0.75) * smoothstep(0.35, 1.0, thick); vec2 q = W * p, dx = W * pX, dy = W * pY; const vec2 k1 = vec2(0.031, 0.011), k2 = vec2(0.150, 0.047);
    vec2 g = (textureGrad(tRelief, vec3(q * k1 + 0.2, LAY[SNOW].x), dx * k1, dy * k1).rg * 2.0 - 1.0) * vec2(1.0, 0.45) * 1.05 + (textureGrad(tRelief, vec3(q * k2 + (big.rg - 0.5) * 0.12, LAY[SNOW].x), dx * k2, dy * k2).rg * 2.0 - 1.0) * vec2(1.0, 0.45) * 0.45 * smoothstep(0.30, 0.70, big.r); g = g * W; n += (Tn * g.x + Bn * g.y) * snow * open_;
    if (gShade > 0.05 && dist < 60.0) { const float k = 0.17; g = textureGrad(tRelief, vec3(p * k, LAY[MOSS].x), pX * k + vec2(0.018, 0.0), pY * k + vec2(0.0, 0.018)).rg * 2.0 - 1.0; n += (Tn * g.x + Bn * g.y) * 0.62 * gShade * snow; }      // in the woods it drapes over the hummocks
    if (dist < 60.0 && uSunDir.w > 0.0) { float e = max(min(length(pX), length(pY)), 0.0012), s = exp2(ceil(log2(e))); uvec2 cell = uvec2(ivec2(floor(p / s)) + 200000) * uvec2(1597334673u, 3812015801u); uint k = (cell.x ^ cell.y) * 1597334673u; k ^= k >> 15; k *= 2798796415u; float a = float(k & 1023u) * 0.0061359, b = float((k >> 10) & 1023u) / 1023.0; vec3 cr = normalize(N0 + vec3(cos(a), 0.0, sin(a)) * b * 0.85), H = normalize(V + uSunDir.xyz); gGlow += uSunCol.rgb * uSunCol.w * smoothstep(0.9980, 0.9998, dot(cr, H)) * 3.5 * min(1.0, 0.0017 * dist / e) * snow * step(0.35, float(k >> 20) / 4095.0) * smoothstep(60.0, 20.0, dist); }
  }

  // ---- far away ---- the floor of the woods sinks into the shade of the trees
  float woods = A.r * smoothstep(70.0, 240.0, dist); c = mix(c, mix(palSpruce(), palBirch() * 0.45, A.g * 0.8) * (0.55 + 0.7 * mid.a), woods * 0.75 * (1.0 - cover * 0.65));
  gN = normalize(N0 + n); gRough = clamp(r, 0.05, 1.0); gAO = mix(1.0, ao, 0.7) * mix(1.0, 0.80, gShade) * (1.0 - 0.25 * max(hollow, 0.0)); diffuseColor.rgb = c * mix(0.84, 1.14, big.r);
  // ---- light through the lake ---- and next to no shine left on the stones in it
  if (depth > 0.0) { gShine *= mix(1.0, 0.09, smoothstep(0.0, 0.05, depth)); float ct = sqrt(1.0 - (1.0 - V.y * V.y) * 0.566), cs = sqrt(1.0 - (1.0 - uSunDir.y * uSunDir.y) * 0.566); gTint = exp(-${TEA} * depth * (mix(1.0 / max(ct, 0.3), 0.0, uGround.y) + 1.0 / max(cs, 0.3))); vec2 s = vec2(uClock.x * 0.021, uClock.x * 0.017); float web = min(texture2D(tNoise, p * 0.21 + s + n2 * 0.03).g, texture2D(tNoise, p * 0.17 - s.yx + 0.4).g); gSun *= 1.0 + (pow(web, 3.0) * 4.0 - 0.75) * smoothstep(0.03, 0.4, depth) * exp(-depth * 0.7) * uSunDir.w; }
}
`;

/** The full ground material. `shared` = uniforms from the data maps, layers and sun map. */
export function groundMaterial(G, shared, patch) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), wallows = WALLOWS.map((w) => new THREE.Vector4(w.x, w.z, w.r, w.id)); m.defines = { ...m.defines };
  m.userData.ground = { value: new THREE.Vector4(48, 0, 0, 0) };   // x reach of real grass blades, y 1 while the camera is under water
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { tNoise: { value: noiseTexture(G) }, uWallow: { value: wallows }, uGround: m.userData.ground, uEye: patch.eye, uMorph: patch.morph });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_PATCH).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', 'vec3 transformed = patchVertex();');
    // inside the shadow map trees cast real shadows and only the hills are looked up; beyond it the sun map knows about both
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_HEAD).replace('#include <map_fragment>', FRAG_MAIN).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * gN), nonPerturbedNormal = normal;').replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_begin>', /* glsl */`
float sunHere = gSun.y; vec3 lamps = vec3(0.0);
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{ vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; vec2 e = min(c.xy, 1.0 - c.xy); sunHere = mix(gSun.y, gSun.x, smoothstep(0.0, 0.07, min(e.x, e.y)) * step(c.z, 1.0)); }
#endif
${lightLoop('sunHere; lamps = reflectedLight.directSpecular')}`)
      .replace('#include <aomap_fragment>', /* glsl */`
// skylight, and what sunlit ground, trunks and crowns around scatter back: under trees that is most of what there is
reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse * 1.25 + material.diffuseColor * uSunCol.rgb * uSunCol.w * uSunDir.w * gSun.x * mix(vec3(0.012 + 0.022 * uSunDir.y), vec3(0.052, 0.046, 0.022) * (0.55 + 0.9 * uSunDir.y), gShade)) * gAO; reflectedLight.directSpecular = (lamps + (reflectedLight.directSpecular - lamps) * sunDisc(gSun.x)) * mix(1.0, gAO, 0.7) * gShine;
if (gFilm > 0.0) { vec3 V = normalize(cameraPosition - vFogWP), R = reflect(-V, gN); R.y = abs(R.y); float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, gN), 0.0), 5.0); reflectedLight.indirectSpecular += skyInMirror(R) * F * gFilm * mix(1.0, 0.30, gShade * smoothstep(0.9, 0.3, R.y)); reflectedLight.indirectDiffuse *= 1.0 - F * gFilm; }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * gTint + gGlow * sunHere * sunDisc(gSun.x);\n#include <opaque_fragment>');
  };
  return m;
}

const FAR_FRAG = /* glsl */`
vec3 gN; float gSun, gAO;
{
  vec2 p = vFogWP.xz, uv = MAP_UV(p); vec4 A = texture2D(tMaskA, uv), B = texture2D(tMaskB, uv), C = texture2D(tCanopy, uv), mac = texture2D(tMacro, uv), n = texture2D(tNoise, p * 0.031); gN = normalize(vec3(mac.x, sqrt(max(0.05, 1.0 - dot(mac.xy, mac.xy))), mac.y));
  vec3 c = mix(grassTint(p, 0.5), mix(palNeedles(), palLitter(), A.g), A.r * 0.8); c = mix(c, mix(palSpruce(), palBirch() * 0.5, A.g * 0.8) * (0.6 + 0.6 * n.r), A.r * 0.6); c = mix(c, vec3(0.21, 0.20, 0.185) * (0.7 + 0.5 * n.a), smoothstep(0.35, 0.65, A.a)); c = mix(c, vec3(0.055), B.b * 0.8); c = mix(c, vec3(0.30, 0.24, 0.17), max(B.a, B.g * 0.7)); c = mix(c, vec3(0.85, 0.87, 0.91), uWeather.x * smoothstep(0.55, 0.8, gN.y) * (1.0 - 0.5 * C.r));
  diffuseColor.rgb = c; gAO = mix(1.0, 0.6, clamp(C.r + C.g, 0.0, 1.0)) * 1.25; gSun = sunReach(vFogWP).y;
}`;
/** The land as the lake sees it: right shapes, right colours, no detail. */
export function reflectedMaterial(G, shared, patch) {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { tNoise: { value: noiseTexture(G) }, uEye: patch.eye, uMorph: patch.morph });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_PATCH).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', 'vec3 transformed = patchVertex();');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D tMacro, tMaskA, tMaskB, tCanopy, tNoise;${GLSL_SHARED}${GLSL_PALETTE}${MAP_UV}${GLSL_SUNMAP}`).replace('#include <map_fragment>', FAR_FRAG).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * gN);').replace('#include <normal_fragment_maps>', '').replace('#include <lights_fragment_begin>', lightLoop('gSun')).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO;');
  };
  return m;
}
