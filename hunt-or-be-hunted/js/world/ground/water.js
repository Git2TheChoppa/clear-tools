// The lake, the bog pools, the slow outlet and the creek. Seen from above it is a mirror over dark tea; from below, a bright window.
// The terrain shader tints the bed for depth, so this surface only adds what the water itself does: reflection, murk, glitter, foam, ice.
import * as THREE from 'three';
import { RNG, clamp, smooth, fbm2 } from '../../core/math.js';
import { globalUniforms, GLSL_GLOBALS, GLSL_SHARED, GLSL_FOG } from '../../render/globals.js';
import { noiseTexture } from '../../render/noisetex.js';
import { GLSL_PALETTE } from '../palette.js';
import { WORLD, RIVER_IN, RIVER_OUT, ISLAND } from '../layout.js';
import { riverIn, riverOut, lakeSD } from '../heightfield.js';
import { GLSL_HEIGHT, MAP_UV, alongLine } from './maps.js';
import { GLSL_SKY, GLSL_RAIN, GLSL_BANK } from './surface.js';
import { GLSL_SUNMAP } from './sunmap.js';
import { createPass } from './pass.js';

const { half, res: N, cell } = WORLD, TAU = Math.PI * 2, WAVES = 36, RINGS = 24;
/** The picture of the shore: an oval round the lake (centre, half axes) unrolled into `w` columns, `top` metres high; rows above `rows` hold the island, `wide` metres across. */
const STRIP = { x: 5, z: 20, a: 140, b: 88, w: 2048, h: 96, rows: 64, top: 26, wide: 36 }, f1 = (x) => x.toFixed(4);

// A square of open water, 6.5 m a side, moving by the real dispersion law. rg = slope, a = slope squared, all scaled so the mean square is 1.
const WAVE_FRAG = /* glsl */`uniform vec4 uW[${WAVES}]; varying vec2 vUv; void main(){ vec2 s = vec2(0.0); for (int i = 0; i < ${WAVES}; i++) { vec4 w = uW[i]; s += normalize(w.xy) * w.w * cos(dot(w.xy, vUv) * 6.2831853 + w.z); } gl_FragColor = vec4(s, 0.0, dot(s, s)); }`;

const VERT = /* glsl */`attribute vec4 aStream; varying vec3 vWp; varying vec4 vStream; void main(){ vWp = position; vStream = aStream; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const FRAG = GLSL_GLOBALS + GLSL_SHARED + GLSL_FOG + MAP_UV + GLSL_HEIGHT + GLSL_PALETTE + GLSL_SKY + GLSL_SUNMAP + GLSL_RAIN + GLSL_BANK + /* glsl */`
uniform sampler2D tWave, tMirror, tNoise, tLines, tCanopy, tSkyline, tShore; uniform mat4 uMirrorMat; uniform float uMirrorOn; uniform vec4 uRing[${RINGS}]; uniform vec4 uRingBox; uniform vec2 uDrift; varying vec3 vWp; varying vec4 vStream;
const float PI = 3.14159265;
#ifdef SMEAR
#define GLINT 2.2e-5
#else
#define GLINT 4e-4   // smooth coarse waves: a wider shimmer instead of one hard white blot
#endif
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
float gRag = 0.0;   // slope of the ripples too small to see
/** Hills, woods and sky without the mirror picture: far skyline as seen from the middle of the lake, and in front of it the trees along the shore from a strip painted once. */
vec3 fakeMirror(vec3 r, vec4 fog){
  float az = atan(r.z, r.x) * 0.15915494, el = asin(clamp(r.y, 0.0, 1.0)), top = texture2D(tSkyline, vec2(az, 0.5)).r * 0.7, flat_ = max(length(r.xz), 1e-3); vec2 d = r.xz / flat_;
  vec3 amb = uSkyAmb.rgb * uSkyAmb.w, sun = uSunCol.rgb * uSunCol.w * uSunDir.w, hill = mix(vec3(0.022, 0.030, 0.016) * (amb * 0.3 + sun * 0.10), fog.rgb, 0.42 + 0.3 * smoothstep(0.0, 0.25, top)), col = mix(hill, skyInMirror(r), smoothstep(top - 0.012, top + 0.02, el));
  // where this ray meets the shore, and how high above the water
  const vec2 mid = vec2(${f1(STRIP.x)}, ${f1(STRIP.z)}), axes = vec2(${f1(STRIP.a)}, ${f1(STRIP.b)}); vec2 o = (vWp.xz - mid) / axes, k = d / axes; float in_ = smoothstep(1.3, 1.0, dot(o, o)); if (in_ <= 0.0) return col;
  float A = dot(k, k), B = dot(o, k), t = max((-B + sqrt(max(B * B - A * (dot(o, o) - 1.0), 0.0))) / A, 1.0), slope = r.y / flat_, blur = log2(1.0 + gRag * t * 2.5); vec2 h = o + k * t;
  vec4 w = textureLod(tShore, vec2(atan(h.y, h.x) * 0.15915494, min(slope * t / ${f1(STRIP.top)}, 0.985) * ${f1(STRIP.rows / STRIP.h)}), blur) * smoothstep(${f1(STRIP.top)}, ${f1(STRIP.top)} * 0.9, slope * t);
  // the island stands closer
  vec2 q = vec2(${f1(ISLAND.x)}, ${f1(ISLAND.z)}) - vWp.xz; float al = dot(q, d), si = dot(q, vec2(-d.y, d.x)); if (al > 1.0 && abs(si) < ${f1(STRIP.wide)} * 0.5 && slope * al < ${f1(STRIP.top)}) { vec4 i = textureLod(tShore, vec2(0.5 + si / ${f1(STRIP.wide)}, ${f1(STRIP.rows / STRIP.h)} + 0.02 + slope * al / ${f1(STRIP.top)} * (0.98 - ${f1(STRIP.rows / STRIP.h)})), blur); w = i + w * (1.0 - i.a); t = mix(t, al, i.a); }
  vec3 lit = 0.3183 * (amb * 0.75 + sun * (0.12 + 0.75 * (0.5 - 0.5 * dot(d, uSunDir.xz)))), wood = (w.r * mix(palSpruce() * 1.3, vec3(0.42, 0.44, 0.48), 0.35 * uWeather.x) + w.g * mix(palBirch(), vec3(0.24, 0.22, 0.21), uSeason.y) + w.b * mix(palGrassTip() * 0.5, vec3(0.7, 0.73, 0.78), uWeather.x)) * lit;
  float a = w.a - 0.55 * uSeason.y * min(w.g, w.a), clear = (1.0 - fog.a) * (1.0 - valleyFog(vec3(vWp.x + d.x * t, slope * t, vWp.z + d.y * t), vWp).a); return mix(col, col * (1.0 - a) + mix(fog.rgb * a, wood, clear), in_);
}
vec3 reflected(vec3 r, vec4 fog){ vec3 fake = fakeMirror(r, fog); if (uMirrorOn < 0.5) return fake; vec4 q = uMirrorMat * vec4(vWp + r * 70.0, 1.0); vec2 uv = q.xy / q.w; vec2 e = smoothstep(vec2(0.0), vec2(0.03), min(uv, 1.0 - uv)); vec3 m = texture2D(tMirror, uv).rgb; return m.r >= 0.0 && m.g >= 0.0 && m.b >= 0.0 ? mix(fake, min(m, vec3(60.0)), e.x * e.y * step(0.0, q.w)) : fake; }
void main(){
  vec2 p = vWp.xz; vec3 toCam = cameraPosition - vWp; float dist = length(toCam), t = uClock.x; vec3 V = toCam / dist; bool under = V.y < 0.0; vec4 fog = valleyFog(vWp, cameraPosition), line = texture2D(tLines, MAP_UV(p)); float far = smoothstep(20.0, 160.0, dist);
  vec4 n1 = texture2D(tNoise, p * 0.021), n2 = texture2D(tNoise, p * 0.11 + 0.3); float in_ = -line.g, run = vStream.w; float still = vWp.y - groundLin(p) - bankRelief(texture2D(tNoise, p * 0.071 + 0.37), texture2D(tNoise, p * 0.43 + 0.11)), depth = still + 0.012 * sin(t * 0.9 + n1.r * 18.0) * (1.0 - run); vec2 sun = sunReach(vWp);

  // ---- waves ---- mirror-calm at the ends of the day and in the lee of the shore, cat's-paws where gusts touch down
  float day = smoothstep(0.06, 0.42, uSunDir.y), gust = texture2D(tNoise, p * 0.0085 - uDrift * 0.0085).r * 0.65 + texture2D(tNoise, p * 0.027 - uDrift * 0.027).r * 0.35, paws = smoothstep(0.42, 0.66, gust); float w = uWind.z; float s0 = (0.0045 + 0.095 * w * w * (0.7 + 0.6 * uWind.w)) * mix(0.42, 1.0, day) * mix(0.45, 2.3, paws) * mix(0.30, 1.0, smoothstep(0.5, 16.0, in_)); s0 += uWeather.z * 0.030;
#ifndef SMEAR
  s0 = max(s0, 0.013 * mix(0.6, 1.0, day) * smoothstep(-0.5, 3.0, in_));   // the painted shore needs a few ripples to look like water
#endif
  vec2 q = p; float churn = vStream.z; if (run > 0.0) q = mix(p, vec2(vStream.x - t * mix(0.7, 1.5, step(0.05, vWp.y)), vStream.y), step(0.5, run)); 
  // rapids stand still over the steps in the bed, and what they whip up is carried off downstream
  float white = 0.0; if (run > 0.0) { vec2 u = vStream.xy; float step0 = texture2D(tNoise, u * vec2(0.047, 0.081)).r * 0.62 + texture2D(tNoise, u * vec2(0.151, 0.190) + 0.3).r * 0.38, step1 = texture2D(tNoise, (u - vec2(2.2, 0.0)) * vec2(0.047, 0.081)).r; white = max(smoothstep(0.70 - 0.40 * churn, 0.84 - 0.36 * churn, step0), 0.55 * smoothstep(0.68 - 0.36 * churn, 0.86 - 0.34 * churn, step1)) * run; }
  s0 = mix(s0, max(s0, 0.030 + 0.09 * churn + 0.20 * white), run);
  // long, middle and short waves; a creek has only the short ones, a hand to an arm apart
  vec4 a = texture2D(tWave, rot(0.4) * q / 21.0), b = texture2D(tWave, rot(-0.7) * q / 6.5, -0.5), c = texture2D(tWave, rot(1.3) * q / mix(1.9, 2.6, run) + n2.r * 0.1, -0.8); float ka = 0.55 * (1.0 - 0.85 * run), kb = mix(0.65, 0.45, run), kc = mix(mix(0.30, 0.55, clamp(s0 * 14.0, 0.0, 1.0)), 1.0, run);
  vec2 S = (rot(-0.4) * a.xy * ka + rot(0.7) * b.xy * kb + rot(-1.3) * c.xy * kc) * s0; float lost = s0 * s0 * (ka * ka * max(0.0, a.a - dot(a.xy, a.xy)) + kb * kb * max(0.0, b.a - dot(b.xy, b.xy)) + kc * kc * max(0.0, c.a - dot(c.xy, c.xy)));
  S *= 1.0 + 3.5 * day * smoothstep(0.2, 0.7, V.y);   // looked down upon, the smallest ripple breaks the clouds up; without it they float there like scum
  if (dist < 60.0) {
    if (distance(p, uRingBox.xy) < uRingBox.z) for (int i = 0; i < ${RINGS}; i++) { vec4 o = uRing[i]; if (o.w <= 0.0) continue; vec2 d = p - o.xy; float r = length(d), x = r - o.z * 0.95, wd = 0.22 + 0.16 * o.z; if (abs(x) < wd * 2.6) S += d / max(r, 0.05) * cos(x * 9.0 / (1.0 + o.z * 0.35)) * exp(-x * x / (wd * wd)) * o.w * exp(-o.z * 0.75) / (1.0 + r * 0.35); }
    if (uWeather.z > 0.01) S += rainRings(p, t, uWeather.z) * 0.30 * smoothstep(34.0, 6.0, dist);
  }
  float lip = smoothstep(0.0, 0.07, depth); S *= lip; vec3 Nw = normalize(vec3(-S.x, 1.0, -S.y));

  if (under) {      // ---- from below ---- everything above is squeezed into a bright trembling disc, the rest mirrors the murk
    vec3 I = -V, nd = -normalize(vec3(-S.x * 2.2, 1.0, -S.y * 2.2)); vec3 T = refract(I, nd, 1.333); float up = max(I.y, 0.0), F = T == vec3(0.0) ? 1.0 : 0.02 + 0.98 * pow(1.0 - clamp(T.y, 0.0, 1.0), 5.0); vec3 murk = uFogCol.rgb * (0.55 + 0.5 * up); vec3 sky = T == vec3(0.0) ? murk : fakeMirror(vec3(T.x, max(T.y, 0.0), T.z), fog) * 1.25 + uSunCol.rgb * uSunCol.w * sun.y * (18.0 * sunDisc(sun.x) * smoothstep(0.9965, 0.9995, dot(T, uSunDir.xyz)) + 0.35 * pow(max(dot(T, uSunDir.xyz), 0.0), 24.0));
    vec3 col = mix(sky * vec3(0.92, 0.80, 0.56), murk, F); gl_FragColor = vec4(mix(col, fog.rgb, fog.a * mix(0.75, 1.0, smoothstep(10.0, 40.0, dist))), 1.0); return; }

  // ---- mirror ----
  float sig = sqrt(lost + 1e-6); gRag = sig; float cv = max(dot(Nw, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - cv, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5)); vec3 R = reflect(-V, Nw); R.y = max(abs(R.y), 0.004) + sig * 0.45; R = normalize(R); vec3 refl;
#ifdef SMEAR
  { vec2 lean = normalize(V.xz) * (sig * 1.1 + 0.0015); refl = reflected(R, fog) * 0.5; vec3 r2 = reflect(-V, normalize(Nw + vec3(lean.x, 0.0, lean.y))), r3 = reflect(-V, normalize(Nw - vec3(lean.x, 0.0, lean.y))); r2.y = max(abs(r2.y), 0.004); r3.y = max(abs(r3.y), 0.004); refl += (reflected(normalize(r2), fog) + reflected(normalize(r3), fog)) * 0.25; }
#else
  refl = reflected(R, fog);
#endif
  if (run > 0.5 || vWp.y > 0.05) refl *= mix(1.0, 0.42, smoothstep(0.75, 0.2, R.y) * clamp(texture2D(tCanopy, MAP_UV(p + R.xz * 9.0)).r + texture2D(tCanopy, MAP_UV(p + R.xz * 9.0)).g, 0.0, 1.0));
  // ---- sun glitter ---- facets steep enough to flash it at us
  vec3 H = normalize(V + uSunDir.xyz); float s2 = 2.0 * (lost + s0 * s0 * 0.10 + GLINT); vec2 hs = -H.xz / max(H.y, 0.05) - S; float D = exp(-dot(hs, hs) / s2) / (PI * s2 * H.y * H.y * H.y * H.y); vec3 glint = uSunCol.rgb * uSunCol.w * uSunDir.w * sun.y * sunDisc(sun.x) * min(D * (0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) / (4.0 * max(cv, 0.06)), 220.0);
  // ---- body ---- brown and nearly black where it is deep
  vec3 light = uSkyAmb.rgb * uSkyAmb.w * 0.3183 + uSunCol.rgb * uSunCol.w * uSunDir.y * 0.3183 * sun.y; float path = max(depth, 0.0) / sqrt(1.0 - (1.0 - V.y * V.y) * 0.566), T = exp(-0.62 * path) ; vec3 body = vec3(0.0135, 0.0088, 0.0034) * light;
  // ---- foam ---- white water in the riffles, a lapping line on the beach
  float foam = 0.0; if (run > 0.0) {      // bubbles in torn streaks along the current, denser where the water breaks and against the stones
    vec2 u = vec2(vStream.x - t * 1.35, vStream.y + (n2.r - 0.5) * 0.35); float streak = texture2D(tNoise, u * vec2(0.16, 0.62)).a * 0.6 + texture2D(tNoise, u * vec2(0.41, 1.35) + vec2(t * 0.05, 0.37)).a * 0.4, clot = texture2D(tNoise, u * vec2(0.83, 1.27)).r, speck = texture2D(tNoise, u * vec2(2.6, 3.4)).b, brim = smoothstep(0.12, 0.02, depth) * churn;
    foam = smoothstep(0.58, 0.98, white * 0.70 + brim * 0.30 + (streak - 0.42) * 0.85 + (clot - 0.5) * 0.75 + (speck - 0.5) * 0.55) * smoothstep(0.02, 0.25, white + brim) * run * (0.55 + 0.8 * speck); foam = min(foam, 0.92); }
  float lap = smoothstep(0.045, 0.012, abs(depth - 0.018 - 0.014 * sin(t * 0.8 + n1.g * 9.0 + n2.r * 5.0))) * smoothstep(0.35, 0.75, n2.a + s0 * 5.0) * (0.10 + 5.0 * s0); foam = clamp(max(foam, lap * (1.0 - run) * 0.8), 0.0, 1.0) * lip;
  vec3 froth = vec3(0.72, 0.74, 0.74) * (uSkyAmb.rgb * uSkyAmb.w * 0.3183 + uSunCol.rgb * uSunCol.w * max(uSunDir.y, 0.25) * 0.3183 * sun.y);

  F *= mix(0.45, 1.0, lip) * smoothstep(0.0, 0.014, depth); float alpha = 1.0 - (1.0 - F) * mix(1.0, T, lip); vec3 around = (1.0 - F) * body * (1.0 - T) + glint * lip; vec3 mirror = max(refl - fog.rgb * fog.a * 0.9, vec3(0.0)) * F; around = mix(around, froth, foam); mirror *= 1.0 - foam; alpha = mix(alpha, 1.0, foam);

  // ---- ice ---- a snowy shelf along the shore, plates adrift beyond it, open water in the middle
  float ice = 0.0; if (uSeason.y > 0.0) {
    float out_ = in_ + (n1.r - 0.5) * 9.0 + (n2.r - 0.5) * 3.0, shelf = smoothstep(7.4, 6.9, out_); vec2 d = p + vec2(t * 0.012, t * 0.007); vec4 cellA = texture2D(tNoise, d * 0.024 + 0.2); float plate = smoothstep(0.80, 0.74, cellA.g + (n2.b - 0.5) * 0.05) * smoothstep(0.46, 0.52, texture2D(tNoise, d * 0.011 + 0.6).r + smoothstep(30.0, 8.0, out_) * 0.35 - smoothstep(18.0, 60.0, out_) * 0.4); ice = max(shelf, plate * step(run, 0.5)) * uSeason.y * smoothstep(1.62, 1.74, distance(p, uPlayerP.xz) + (n2.r - 0.5) * 0.7 + (texture2D(tNoise, p * 0.43).r - 0.5) * 0.7); ice *= (1.0 - run * smoothstep(0.55, 0.40, abs(vStream.y) / 6.5)) * smoothstep(-0.012, 0.004, still);
    if (ice > 0.0) { float dust = smoothstep(0.40, 0.62, n2.r * 0.6 + n1.a * 0.5 + 0.12 * uWeather.x) * uWeather.x, crack = smoothstep(0.965, 0.995, texture2D(tNoise, p * 0.043 + n2.rg * 0.02).g), rim = smoothstep(0.55, 0.95, ice) * (1.0 - smoothstep(0.95, 1.0, ice)); vec3 Ni = normalize(vec3((n2.r - 0.5) * 0.05, 1.0, (n2.a - 0.5) * 0.05)); vec3 clear = vec3(0.075, 0.095, 0.100) * (0.7 + 0.6 * n2.a), snow = vec3(0.82, 0.85, 0.90) * (0.92 + 0.12 * texture2D(tNoise, p * 0.7).r); vec3 ic = mix(clear, snow, dust); ic = mix(ic, vec3(0.42, 0.46, 0.48), crack * (1.0 - dust) * 0.7); ic = mix(ic, vec3(0.60, 0.65, 0.68), rim * 0.6); vec3 Ri = reflect(-V, Ni); Ri.y = abs(Ri.y) + 0.02; float Fi = (0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 5.0)) * (1.0 - dust * 0.9) * 0.8;
      vec3 lit = ic * (ambientLit(Ni) + sunLit(Ni, sun.y)); around = mix(around, lit * (1.0 - Fi), ice); mirror = mix(mirror, max(reflected(normalize(Ri), fog) - fog.rgb * fog.a * 0.9, vec3(0.0)) * Fi, ice); alpha = mix(alpha, mix(0.90, 1.0, dust), ice); }
  }
  gl_FragColor = vec4(mirror + lampLit(around, vWp) * (1.0 - fog.a) + fog.rgb * fog.a * alpha, alpha);
}`;

/** Creek and outlet as ribbons need stream coordinates: metres along, metres across, churn 0..1, 1 = flowing. */
function lakeGeometry(G, maps, size) {
  const H = G.terrain.heights, pos = [], str = [], idx = [], seen = new Map(), k = size / cell, m = Math.floor((N - 1) / k);
  const s = new Float32Array(N * N), d = new Float32Array(N * N).fill(99); const len = [0]; for (let i = 1; i < riverOut.length; i++) len[i] = len[i - 1] + Math.hypot(riverOut[i][0] - riverOut[i - 1][0], riverOut[i][1] - riverOut[i - 1][1]); alongLine(riverOut, 24, (c, e, i, t) => { if (Math.abs(e) < Math.abs(d[c])) { d[c] = e; s[c] = len[i] + (len[i + 1] - len[i]) * t; } });
  const vert = (i, j) => { const id = j * (m + 8) + i; if (!seen.has(id)) { seen.set(id, pos.length / 3); const x = i * size - half, z = j * size - half, c = Math.min(N - 1, j * k) * N + Math.min(N - 1, i * k), r = (1 - smooth(RIVER_OUT.w * 1.3, RIVER_OUT.w * 2.4, Math.abs(d[c]))) * smooth(14, 46, s[c]); pos.push(x + 0.013, 0, z + 0.017); str.push(s[c], d[c], 0.02, r); } return seen.get(id); };   // a hair off the round numbers: a level camera exactly above a corner puts it at zero depth, and the whole cell is drawn wrong
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let lo = 1e9; for (let b = 0; b <= k; b++) for (let a = 0; a <= k; a++) { const c = Math.min(N - 1, j * k + b) * N + Math.min(N - 1, i * k + a); if (maps.level[c] <= 0) lo = Math.min(lo, H[c]); } if (lo > 0.04) continue; const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), e = vert(i + 1, j + 1); idx.push(a, c, e, a, e, b); }
  // the outlet runs on past the edge of the map
  const [ax, az] = riverOut[riverOut.length - 1], o = pos.length / 3; for (const [x, z] of [[ax - 14, az], [ax + 14, az], [ax - 90, az + 130], [ax - 40, az + 140]]) { pos.push(x, 0, z); str.push(z, (x - ax) * 0.4, 0.02, 1); } idx.push(o, o + 2, o + 3, o, o + 3, o + 1);
  return build(pos, str, idx);
}
function creekGeometry() {
  const pos = [], str = [], idx = [], w = RIVER_IN.w + 2.6, L = [], [a0, b0] = riverIn; L.push([a0[0] + (a0[0] - b0[0]) * 30, a0[1] + (a0[1] - b0[1]) * 30, a0[2]]); for (const p of riverIn) { L.push(p); if (p[2] < 0.13) break; }
  let s = 0; L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; if (i) s += Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]); const riffle = smooth(0.02, 0.42, fbm2(s * 0.031, 7.7, 2) + 0.12), y = Math.max(0.0, p[2] - 0.12);
    for (const n of [-1, -0.5, 0, 0.5, 1]) { pos.push(p[0] - (dz / l) * n * w, y, p[1] + (dx / l) * n * w); str.push(s, n * w, clamp(0.10 + 0.72 * riffle + 0.10 * Math.abs(n)), smooth(0, 0.3, y)); } if (i) for (let k = 0; k < 4; k++) { const o = i * 5 + k; idx.push(o - 5, o - 4, o, o, o - 4, o + 1); } });
  return build(pos, str, idx);
}
/** Paints every tree near the shore into the strip, far ones first. RGB = light on needles, leaves and pale things (bark, grass on the bank), A = coverage. */
function paintShore(px, trees) {
  px.fill(0); const { w, h, rows, top, wide } = STRIP, R = new RNG('shore');
  const dab = (u0, k, width, y0, dark, t) => {      // u0 = column of the trunk, k = shrink with distance, width = metres one column covers
    const kind = t.kind, leafy = /birch|aspen|apple/.test(kind), bare = kind === 'snag' || kind === 'burnt', crown = kind === 'pine' ? 0.5 : leafy ? 0.26 : 0.06, rad = bare ? 0 : clamp(t.h * (kind === 'pine' ? 0.16 : leafy ? 0.17 : 0.14), 0.5, 3.4), n = Math.ceil(((rad + 0.5) * k) / width), high = y0 ? h - rows : rows, light = dark * R.range(0.7, 1.15);
    for (let j = 1; j < high - 1; j++) { const s = ((((j - 0.5) / high) * top) / k - Math.max(0, t.y)) / t.h; if (s < 0) continue; if (s > 1) break; const f = (s - crown) / (1 - crown), hw = f < 0 || bare ? 0 : kind === 'pine' || leafy ? rad * Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2)) : rad * (1 - f);
      for (let i = -n; i <= n; i++) { const d = (Math.abs(i) * width) / k, wood = d < Math.max(0.16, (width / k) * 0.5); if (d > hw * R.range(0.72, 1.12) && !wood) continue; const o = ((j + y0) * w + (((u0 + i) % w) + w) % w) * 4, c = d > hw * 1.12 ? 2 : leafy ? 1 : 0, l = clamp((c === 2 ? (leafy ? 0.8 : 0.25) : 0.55 + 0.75 * s) * light * R.range(0.8, 1.2)); px[o] = px[o + 1] = px[o + 2] = 0; px[o + c] = l * 255; px[o + 3] = 255; } }
  };
  const shore = [], isle = []; for (const t of trees) { if (!t.standing || t.h < 2.5) continue; if (Math.hypot(t.x - ISLAND.x, t.z - ISLAND.z) < wide / 2) isle.push([Math.abs(t.z - ISLAND.z), t]); else { const e = lakeSD(t.x, t.z); if (e > 0.5 && e < 60) shore.push([e, t]); } } const far = (a, b) => b[0] - a[0];
  for (const [, t] of shore.sort(far)) { const x = (t.x - STRIP.x) / STRIP.a, z = (t.z - STRIP.z) / STRIP.b, q = Math.hypot(x, z), a = Math.atan2(z, x), k = 100 / (100 + Math.max(0, (1 - 1 / q) * Math.hypot(t.x - STRIP.x, t.z - STRIP.z))); dab(Math.round((a / TAU) * w), k, (Math.hypot(STRIP.a * Math.sin(a), STRIP.b * Math.cos(a)) * TAU) / w, 0, 0.45 + 0.55 * k, t); }
  for (const [, t] of isle.sort(far)) dab(Math.round((0.5 + (t.x - ISLAND.x) / wide) * w), 1, wide / w, rows, 1, t);
  for (let i = 0; i < w; i++) for (const [y, a] of [[0, 1], [1, 0.8], [rows, Math.abs(i / w - 0.5) < 0.3 ? 1 : 0]]) { const o = (y * w + i) * 4; if (a && (y !== 1 || !px[o + 3])) { px[o] = px[o + 1] = 0; px[o + 2] = R.range(0.35, 0.75) * 255; px[o + 3] = a * 255; } }
}
function build(pos, str, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aStream', new THREE.Float32BufferAttribute(str, 4)); g.setIndex(idx); g.computeBoundingSphere(); return g; }

export function createWater(G, maps, shared, horizon) {
  const r = G.renderer, Q = G.quality, pass = createPass(r), low = Q.tier === 'low';
  // ---- wave field ----
  const R = new RNG('waves'), side = low ? 128 : 256, waves = Array.from({ length: WAVES }, (_, i) => { const k = 2.2 * Math.pow(low ? 9 : 17, i / (WAVES - 1)), a = R.range(-1, 1) * R.range(0.3, 1.5), x = Math.round(Math.cos(a) * k) || 1, y = Math.round(Math.sin(a) * k), m = Math.hypot(x, y); return { v: new THREE.Vector4(x, y, 0, Math.pow(m, -0.35)), ph: R.next() * TAU, om: Math.sqrt((9.81 * TAU * m) / 6.5) }; }), norm = Math.sqrt(waves.reduce((s, w) => s + (w.v.w * w.v.w) / 2, 0)); for (const w of waves) w.v.w /= norm;
  const wt = new THREE.WebGLRenderTarget(side, side, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, Q.aniso) }), wm = pass.material(WAVE_FRAG, { uW: { value: waves.map((w) => w.v) } });
  // ---- skyline, for reflections without a mirror picture ----
  const W = 512, sky = new Uint8Array(W), T = G.terrain; for (let i = 0; i < W; i++) { const a = (i / W) * TAU, c = Math.cos(a), s = Math.sin(a); let e = horizon.skyline(a); for (let d = 90; d < 700; d += 9) { const x = 10 + c * d, z = 20 + s * d; if (Math.max(Math.abs(x), Math.abs(z)) > half) break; e = Math.max(e, Math.atan2(T.heightAt(x, z) + 9 * T.forestAt(x, z), d)); } sky[i] = clamp(e / 0.7) * 255; }
  const tSky = new THREE.DataTexture(sky, W, 1, THREE.RedFormat); tSky.wrapS = THREE.RepeatWrapping; tSky.minFilter = tSky.magFilter = THREE.LinearFilter; tSky.needsUpdate = true;
  const tShore = new THREE.DataTexture(new Uint8Array(STRIP.w * STRIP.h * 4), STRIP.w, STRIP.h); tShore.wrapS = THREE.RepeatWrapping; tShore.magFilter = THREE.LinearFilter; tShore.minFilter = THREE.LinearMipmapLinearFilter; tShore.generateMipmaps = true; tShore.needsUpdate = true;

  const rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 9, 0)), box = new THREE.Vector4(), drift = new THREE.Vector2(); let next = 0;
  const u = { ...globalUniforms(G), tWave: { value: wt.texture }, tMirror: { value: null }, tNoise: { value: noiseTexture(G) }, tLines: shared.tLines, tCanopy: shared.tCanopy, tHeight: shared.tHeight, tSun: shared.tSun, tSkyline: { value: tSky }, tShore: { value: tShore }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uRing: { value: rings }, uRingBox: { value: box }, uDrift: { value: drift } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: {}, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
  const lake = new THREE.Mesh(lakeGeometry(G, maps, low ? 8 : 4), mat), creek = new THREE.Mesh(creekGeometry(), mat); lake.name = 'lake'; creek.name = 'creek'; for (const m of [lake, creek]) { m.renderOrder = -10; m.frustumCulled = m === creek; G.scene.add(m); }   // before every other see-through thing, so splashes draw over it

  // ---- planar mirror ---- the scene's layer 1 from a camera hung upside down under the lake
  const mcam = new THREE.PerspectiveCamera(), eye = new THREE.Vector3(), rotM = new THREE.Matrix4(), aim = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), size = new THREE.Vector2(), up = new THREE.Vector3(0, 1, 0); mcam.layers.set(1); let rt = null, frame = 0, mirrored = null;
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), tiles = []; { const P = lake.geometry.attributes.position, m = new Map(); for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), id = Math.floor(x / 64) + ',' + Math.floor(z / 64); if (!m.has(id)) m.set(id, new THREE.Box3()); m.get(id).expandByPoint(eye.set(x, 0, z)); } tiles.push(...m.values()); }
  const inView = (cam) => { fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const b of tiles) if (fr.intersectsBox(b)) return true; return false; };
  function mirror(cam) {
    r.getDrawingBufferSize(size).multiplyScalar(Q.reflect).round(); size.x = Math.max(8, size.x); size.y = Math.max(8, size.y); if (!rt || rt.width !== size.x || rt.height !== size.y) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); u.tMirror.value = rt.texture; }
    eye.setFromMatrixPosition(cam.matrixWorld); rotM.extractRotation(cam.matrixWorld); aim.set(0, 0, -1).applyMatrix4(rotM).add(eye); aim.y *= -1; mcam.position.set(eye.x, -eye.y, eye.z); mcam.up.set(0, 1, 0).applyMatrix4(rotM); mcam.up.y *= -1; mcam.lookAt(aim); mcam.near = cam.near; mcam.far = cam.far; mcam.updateMatrixWorld(); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
    const pm = mcam.projectionMatrix.copy(cam.projectionMatrix), e = pm.elements; e[0] *= 0.92; e[5] *= 0.92;   // a little wider than the view, for ripples that look past its edge
    u.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pm).multiply(mcam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(up, aim.set(0, -0.05, 0)).applyMatrix4(mcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; mcam.projectionMatrixInverse.copy(pm).invert();
    G.scene.matrixWorldAutoUpdate = false; pass.render(G.scene, mcam, rt); G.scene.matrixWorldAutoUpdate = true; mirrored = cam;
  }
  // Hills and trees often hide the lake although it lies ahead. The graphics card says whether any of it showed, so the player's mirror can rest.
  const gl = r.getContext(), ANY = gl.ANY_SAMPLES_PASSED_CONSERVATIVE; let query = null, asking = false, asked = false, seen = true; r.domElement.addEventListener('webglcontextlost', () => { query = null; asking = asked = false; seen = true; });
  for (const m of [lake, creek]) m.onBeforeRender = (_, __, cam) => { u.uMirrorOn.value = rt && cam === mirrored && m === lake ? 1 : 0; mat.uniformsNeedUpdate = true; if (m === lake && cam === G.camera && !asked && Q.reflect > 0 && (query ??= gl.createQuery())) { gl.beginQuery(ANY, query); asking = true; } };
  lake.onAfterRender = () => { if (asking) { gl.endQuery(ANY); asking = false; asked = true; } };
  const answer = () => { if (asked && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { seen = gl.getQueryParameter(query, gl.QUERY_RESULT) > 0; asked = false; } };
  // Any camera about to draw the valley gets its own reflection first. By now the sky has set the light for this very picture.
  const before = G.scene.onBeforeRender; G.scene.onBeforeRender = (r_, scene, cam, target) => {
    before?.call(scene, r_, scene, cam, target); const main = cam === G.camera; if (cam === mcam || !cam.layers.isEnabled(0)) return; if (main) answer();
    const ahead = Q.reflect > 0 && eye.setFromMatrixPosition(cam.matrixWorld).y > 0 && inView(cam); if (main && !ahead) seen = true;
    if (!ahead || (main && !seen)) mirrored = null; else if (!main || mirrored !== cam || frame++ % (Q.tier === 'medium' ? 2 : 1) === 0) mirror(cam);
  };

  const api = {
    lake, creek,
    setTrees(trees) { paintShore(tShore.image.data, trees); tShore.needsUpdate = true; },
    update(dt) {
      const t = G.time, w = G.u.uWind.value; for (const q of waves) q.v.z = (q.ph - q.om * t) % TAU; pass.draw(wm, wt); drift.x += w[0] * dt * (1 + 5 * w[2]); drift.y += w[1] * dt * (1 + 5 * w[2]);
      let n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of rings) { if (q.w <= 0) continue; q.z += dt; if (q.z > 5.5) { q.w = 0; continue; } n++; const e = q.z + 1.6; x0 = Math.min(x0, q.x - e); x1 = Math.max(x1, q.x + e); z0 = Math.min(z0, q.y - e); z1 = Math.max(z1, q.y + e); } if (n) box.set((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, n); else box.set(0, 0, -1, 0);
    },
    splash(x, z, k = 1) { const q = rings[next]; next = (next + 1) % RINGS; q.set(x, z, 0, clamp(0.10 + 0.22 * k, 0.05, 0.6)); },
    quality() { if (Q.reflect > 0) mat.defines.SMEAR = 1; else { delete mat.defines.SMEAR; rt?.dispose(); rt = null; u.tMirror.value = null; mirrored = null; } mat.needsUpdate = true; },
  };
  api.quality(); return api;
}

