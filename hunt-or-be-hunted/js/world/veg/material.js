// The one material that draws every near plant, log and boulder. The vertex shader pulls corners out of the store (see mesher.js), places the
// instance, bends it in the wind and topples it; the fragment shader is three's Lambert with leaves that let light through.
// Each instance is 16 numbers:
//   iA  x, y, z, yaw
//   iB  width scale, height scale, how much is left to eat (0..64) + random seed (0..1), first quad in the store
//   iC  quad count + 16384 * detail slot, direction of a tilt or fall, then either (tilt angle, 0) or (start time, fall time * 32 * 4 + final angle)
//       or (start time, -shake strength)
//   iD  range of distances for detail slot 3 (see batch.js), height above which the sun clears the forest around, how closed the canopy is,
//       and for broken trees height of the tree * 8 (whole number) + height of the break (below 1)
import * as THREE from 'three';
import { GLSL_GLOBALS, GLSL_SHARED } from '../../render/globals.js';
import { GLSL_PALETTE } from '../palette.js';

/** Eyes see hardly any colour by moonlight, and leaves lit from behind would be the first to give the trick away. uVegCam.w = night. */
export const GLSL_NIGHT = 'vec3 nightEye(vec3 c){ return mix(c, vec3(dot(c, vec3(0.1, 0.5, 0.25))), 0.75 * uVegCam.w); }';
/** Colours by kind: a,b leaf colours (mixed per leaf), w wood, x accent (berries, petals). p = light let through, wrap, share of leaves fallen, snow held. */
export const GLSL_PLANT_COLOUR = /* glsl */ `
void plantColour(float kind, float seed, vec2 wxz, out vec3 a, out vec3 b, out vec3 w, out vec3 x, out vec4 p){
  float au = uSeason.x, wi = uSeason.y, sp = uSeason.z, su = uSeason.w; w = vec3(0.085, 0.062, 0.046); x = vec3(0.1, 0.05, 0.03);
  p = vec4(0.5, 0.3, 0.0, 1.0);
  if (kind < 16.5) {
    a = palSpruce() * vec3(2.2, 2.05, 2.3); b = palSpruce() * vec3(3.9, 3.2, 3.2) + vec3(0.03, 0.055, 0.0) * sp;
    p = vec4(0.16, 0.35, 0.0, 1.0);
  }
  else if (kind < 17.5) { a = palSpruce() * vec3(2.2, 1.95, 2.0); b = palSpruce() * vec3(3.6, 2.9, 2.4); p = vec4(0.12, 0.35, 0.0, 1.0); }
  else if (kind < 18.5) {
    a = palPine() * 1.65; b = palPine() * vec3(3.0, 2.7, 1.9); p = vec4(0.3, 0.35, 0.0, 1.0); w = vec3(0.13, 0.075, 0.048);
  }
  else if (kind < 20.5) {
    float asp = step(19.5, kind), late = smoothstep(0.1, 0.0, seed) * au, red = smoothstep(0.8, 0.95, seed) * au * (1.0 - asp);
    a = mix(palBirch(), mix(palBirch(), palBirchAlt(), 0.7), red);
    b = mix(palBirch() * vec3(0.9, 1.12, 1.4), palBirchAlt(), 0.35 + 0.5 * red); a = mix(a, vec3(0.66, 0.42, 0.035), asp * au);
    b = mix(b, vec3(0.6, 0.5, 0.06), asp * au * 0.8); a = mix(a, vec3(0.16, 0.2, 0.035), late);
    b = mix(b, vec3(0.34, 0.31, 0.045), late); a = mix(a, vec3(dot(a, vec3(0.3, 0.6, 0.1))), 0.14 * (sp + su));
    b = mix(b, vec3(dot(b, vec3(0.3, 0.6, 0.1))), 0.14 * (sp + su));
    p = vec4(0.58 + 0.34 * au, 0.5, wi + au * 0.1 + smoothstep(0.35, 0.7, vnoise(wxz * 0.03)) * au * 0.16, 0.35);
    w = vec3(0.13, 0.095, 0.078);
  }
  else if (kind < 21.5) {
    a = vec3(0.14, 0.15, 0.036) * au + vec3(0.12, 0.08, 0.05) * wi + vec3(0.13, 0.21, 0.04) * sp + vec3(0.06, 0.115, 0.024) * su;
    b = vec3(0.33, 0.24, 0.045) * au + vec3(0.12, 0.08, 0.05) * wi + vec3(0.2, 0.28, 0.07) * sp + vec3(0.09, 0.15, 0.03) * su;
    p = vec4(0.6, 0.4, wi * 0.97 + au * 0.24, 0.35); w = vec3(0.1, 0.085, 0.07);
  }
  else if (kind < 22.5) {
    a = vec3(0.19, 0.105, 0.035) * au + vec3(0.15, 0.09, 0.045) * wi + vec3(0.13, 0.22, 0.035) * sp
      + vec3(0.065, 0.14, 0.022) * su;
    b = vec3(0.33, 0.215, 0.07) * au + vec3(0.22, 0.14, 0.075) * wi + vec3(0.18, 0.28, 0.05) * sp + vec3(0.1, 0.18, 0.03) * su;
    float g = smoothstep(0.5, 0.7, seed) * au; a = mix(a, vec3(0.085, 0.12, 0.03), g); b = mix(b, vec3(0.21, 0.21, 0.045), g);
    p = vec4(0.7, 0.45, 0.0, 0.7); w = a * 0.6;
  }
  else if (kind < 23.5) {
    a = vec3(0.24, 0.2, 0.04) * au + palShrub() * (1.0 - au);
    b = vec3(0.45, 0.3, 0.045) * au + palShrub() * vec3(1.4, 1.2, 1.1) * (1.0 - au); p = vec4(0.7, 0.45, wi + au * 0.14, 0.5);
    w = vec3(0.12, 0.075, 0.04);
  }
  else if (kind < 25.5) { // 24 blueberry, 25 dwarf birch: from bush to bush wine red, rust, or still olive
    float d = step(24.5, kind), wine = smoothstep(0.45, 0.2, seed), late = smoothstep(0.68, 0.9, seed);
    vec3 ra = mix(vec3(0.17, 0.052, 0.03), vec3(0.095, 0.022, 0.022), wine),
      rb = mix(mix(vec3(0.15, 0.045, 0.03), vec3(0.27, 0.125, 0.045), d), vec3(0.19, 0.045, 0.03), wine);
    ra = mix(ra, vec3(0.085, 0.085, 0.028), late); rb = mix(rb, vec3(0.2, 0.13, 0.04), late);
    a = mix(palShrub(), ra, au); b = mix(palShrub() * mix(vec3(0.72, 0.5, 0.8), vec3(1.35), d), rb, au);
    p = vec4(mix(0.55, 0.32, au), 0.4, wi * 0.9, 0.8); w = vec3(0.1, 0.05, 0.035); x = vec3(0.032, 0.04, 0.115);
  }
  else if (kind < 26.5) {
    a = palReed() * 0.75; b = palReed() * vec3(1.25, 1.2, 1.15); w = vec3(0.11, 0.055, 0.03); x = vec3(0.12, 0.055, 0.028);
    p = vec4(0.55, 0.4, 0.0, 0.5);
  }
  else if (kind < 27.5) {
    a = vec3(0.135, 0.042, 0.026) * au + vec3(0.13, 0.09, 0.055) * wi + vec3(0.1, 0.19, 0.03) * sp
      + vec3(0.065, 0.13, 0.028) * su;
    b = vec3(0.26, 0.12, 0.045) * au + vec3(0.16, 0.11, 0.07) * wi + vec3(0.15, 0.24, 0.04) * sp + vec3(0.09, 0.16, 0.035) * su;
    x = vec3(0.17, 0.135, 0.1) * (au + wi) + vec3(0.225, 0.09, 0.165) * (sp + su); w = vec3(0.13, 0.05, 0.04);
    p = vec4(0.6 - 0.25 * au, 0.45, au * 0.32 + wi * 0.6, 0.6);
  }
  else if (kind < 28.5) {
    a = vec3(0.13, 0.12, 0.03) * au + vec3(0.1, 0.07, 0.04) * wi + vec3(0.09, 0.15, 0.03) * sp + vec3(0.05, 0.11, 0.022) * su;
    b = vec3(0.3, 0.17, 0.04) * au + vec3(0.1, 0.07, 0.04) * wi + vec3(0.13, 0.19, 0.045) * sp + vec3(0.075, 0.15, 0.03) * su;
    p = vec4(0.25, 0.2, 0.0, 1.0);
  }
  else if (kind < 29.5) { a = b = x = vec3(0.78, 0.76, 0.66); p = vec4(0.5, 0.4, 0.0, 0.0); }
  else if (kind < 30.5) { a = b = w = vec3(0.13, 0.112, 0.095); p = vec4(0.0, 0.3, 0.0, 0.4); }
  else if (kind < 31.5) { a = vec3(0.105, 0.125, 0.075); b = vec3(0.19, 0.215, 0.13); p = vec4(0.5, 0.5, 0.0, 0.5); }
  else if (kind < 32.5) {
    a = mix(palMoss() * 1.4, vec3(0.17, 0.045, 0.03), au * 0.6); b = palMoss() * vec3(2.0, 1.9, 1.5);
    x = vec3(0.5, 0.028, 0.02) * (au + su) + vec3(0.65, 0.63, 0.52) * sp; p = vec4(0.35, 0.3, 0.0, 1.0);
  }
  else if (kind < 33.5) { a = vec3(0.045, 0.06, 0.018); b = vec3(0.1, 0.12, 0.035); p = vec4(0.5, 0.4, 0.0, 0.0); }
  else if (kind < 34.5) { a = palGrassBase() * 1.25; b = palGrassTip(); p = vec4(0.6, 0.4, 0.0, 0.8); }
  else { a = b = w = vec3(0.016, 0.0145, 0.0135); p = vec4(0.0, 0.2, 0.0, 0.4); }
}
`;
/** Light on and through leaves, for near plants, far impostors and grass alike. The first two keep crowns from going black inside: light scatters from leaf to leaf,
 *  leaves gather skylight from both sides, and a little sun finds its way through (hill = is there any sun here at all). */
export const GLSL_LEAF_LIGHT = /* glsl */ `
float leafAO(float ao){ return mix(0.54, 1.0, ao); }
vec3 leafSky(vec3 sky, float hill) {
  return mix(sky, (uSkyAmb.rgb * uSkyAmb.a + uGndAmb.rgb * uGndAmb.a) * 0.5, 0.5) + uSunCol.rgb * uSunCol.a * hill * 0.055;
}
vec3 leafLight(vec3 albedo, vec3 through, float wrap, float ao, vec3 N, vec3 V, vec3 L, vec3 lit, vec3 sun){
  float nl = dot(N, L), d = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0); d *= mix(1.0, d, 0.35);
  float back = clamp(-dot(V, L), 0.0, 1.0), t = (0.2 + 0.95 * back * back * back) * (1.0 - 0.55 * clamp(nl, 0.0, 1.0));
  return (albedo * lit * d * mix(1.0, ao, 0.45) + through * mix(lit, sun, 0.3 * ao) * t * mix(0.45, 1.0, ao)) * 0.31831;
}
`;
/** Cross-fade: x fades in, y fades out, d = 0..1 decides who goes first. Wood uses a screen pattern, the same for both levels of detail, so no pixel is empty
 *  or doubled. Foliage goes twig by twig, which nobody notices. */
export const GLSL_DITHER = /* glsl */ `
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// The same fixed to a texture instead of the screen: specks that belong to the twigs and move with them. p in texels.
float grit(vec2 p, float mip){ return ign(floor(p * exp2(-floor(mip + 0.5)))); }
bool faded(vec2 f, float d){ d = d * 0.998 + 0.001; return d > f.x || d <= f.y; }
`;

/** Reads painted leaves. Mips average alpha down, so needles and blades would dissolve with distance: `keep` scales it back up. Never reads mips so small
 *  that tiles mix. */
export const GLSL_LEAF_TEX = /* glsl */ `
vec4 leafTex(vec2 uv, float keep, out float mip, out vec4 g) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  mip = 0.5 * log2(max(max(dot(dx * uLeafSize, dx * uLeafSize), dot(dy * uLeafSize, dy * uLeafSize)), 1e-6));
  float k = exp2(min(0.0, 4.2 - mip)); g = vec4(dx, dy) * k; mip = clamp(mip, 0.0, 4.2);
  vec4 t = textureGrad(uLeafA, uv, g.xy, g.zw); t.rgb /= max(t.a, 0.02); t.a *= 1.0 + mip * keep;
  return t;
}
`;
/** Unpacks one corner of the store. */
export const GLSL_STORE = /* glsl */ `
uniform sampler2D uStore;
vec2 un12(float f){ float a = floor(f / 4096.0); return vec2(a, f - a * 4096.0) / 4095.0; }
vec3 un8(float f){ float a = floor(f / 65536.0), r = f - a * 65536.0, b = floor(r / 256.0); return vec3(a, b, r - b * 256.0) / 255.0; }
vec3 octN(vec2 e) {
  e = e * 2.0 - 1.0; vec3 n = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
  return normalize(n);
}
float cornerY(float off, int k) {
  int i = ((int(off) + (gl_VertexID >> 2)) * 4 + k) * 2;
  return texelFetch(uStore, ivec2(i & 1023, i >> 10), 0).y;
}
void corner(float off, out vec4 a, out vec4 b) {
  int i = (int(off) * 4 + gl_VertexID) * 2; ivec2 tc = ivec2(i & 1023, i >> 10); a = texelFetch(uStore, tc, 0);
  b = texelFetch(uStore, tc + ivec2(1, 0), 0);
}
`;
const VERT_PARS = /* glsl */ `
uniform vec4 uVegCam, uLodR[8]; attribute vec4 iA, iB, iC, iD;
varying vec4 vTex, vColA, vColB, vColW, vColX; varying vec3 vWP; varying vec2 vSun; flat varying vec2 vFade; flat varying float vKind;
${GLSL_GLOBALS}${GLSL_SHARED}${GLSL_PALETTE}${GLSL_PLANT_COLOUR}${GLSL_STORE}${GLSL_NIGHT}
vec3 vgPos, vgNor;
// Turn about the horizontal axis square to d, lowering whatever points along d by angle a.
vec3 tip(vec3 p, vec2 d, float a) {
  float c = cos(a), s = sin(a), u = dot(p.xz, d), v = u * c + p.y * s;
  return vec3(p.xz + d * (v - u), p.y * c - u * s).xzy;
}
void vegVertex(){
  vFade = vec2(1.0, 0.0); vKind = 0.0; vTex = vColA = vColB = vColW = vColX = vec4(0.0); vWP = vgNor = vec3(0.0, 1.0, 0.0);
  vSun = vec2(1.0);
  float slot = floor(iC.x / 16384.0), count = iC.x - slot * 16384.0; vgPos = vec3(iA.x, -9999.0, iA.z);
  if (float(gl_VertexID >> 2) >= count) return;
  float dist = distance(iA.xz, uVegCam.xz); vec4 R = uLodR[int(slot + 0.5)];
  if (slot > 2.5 && slot < 3.5) {
    float a = floor(iD.x / 4096.0) * 0.25, b = mod(iD.x, 4096.0) * 0.25;
    R = vec4(a, a > 0.0 ? a * 1.16 + 0.4 : 0.0, b, b * 1.16 + 0.4);
  }
  vFade = vec2(R.y > 0.0 ? smoothstep(R.x, R.y, dist) : 1.0, smoothstep(R.z, R.w, dist));
  if (vFade.x <= 0.0 || vFade.y >= 1.0) return;
  vec4 a, b; corner(iB.w, a, b);
  float amount = floor(iB.z) / 64.0, seed = fract(iB.z), kind = b.w; vec3 m = un8(b.y), sw = un8(b.z); vec2 uv = un12(a.w);
  bool leaf = kind > 15.5;
  if (!leaf && slot < 2.5) vFade = vec2(1.0, 0.0); // trunks hand over whole: the next one already stands inside, and a dithered line is a row of beads
  if ((leaf || kind > 8.5) && m.z > 0.0 && m.z > amount) return; // eaten
  if (!leaf && kind > 8.5 && sw.x > 0.0 && uSeason.y + uSeason.z > 0.5) return; // apples hang on the tree in summer and autumn only
  vec3 S = vec3(iB.x, iB.y, iB.x), p = a.xyz * S, n = normalize(octN(un12(b.x)) / S); float cy = cos(iA.w), sy = sin(iA.w);
  mat2 Y = mat2(cy, -sy, sy, cy); p.xz = Y * p.xz; n.xz = Y * n.xz;
  float up = max(p.y, 0.0), ph = sw.z * 6.2832 + seed * 40.0, t = uClock.x; vec2 d = vec2(sin(iC.y), cos(iC.y)); float fall = 0.0;
  // falling or fallen: accelerates like a real trunk, bounces once or twice, sheds part of its crown. Wood below the break stays standing.
  if (iC.w > 0.0) {
    float hinge = fract(iD.w), T = floor(iC.w / 4.0) / 32.0, end = mod(iC.w, 4.0), u = max(t - iC.z, 0.0) / T;
    float y0 = cornerY(iB.w, 0), y2 = cornerY(iB.w, 2);
    // boughs at the break snap off. The whole card goes: dropping single corners would stretch it into a plank
    if (leaf && min(min(y0, y2), min(cornerY(iB.w, 1), cornerY(iB.w, 3))) * S.y < hinge * 2.4) return;
    if (leaf || max(y0, y2) * S.y > hinge + 0.02) {
      fall = u < 1.0 ? end * sinh(2.2 * u) / 4.45711 : end - 0.075 * abs(sin((u - 1.0) * T * 7.5)) * exp(-(u - 1.0) * T * 3.2);
      if (leaf && u > 1.0 && fract(sw.z * 7.31 + m.y * 3.7) < 0.3) return;
      vec3 q = tip(vec3(p.x, max(p.y - hinge, 0.0), p.z), d, fall); n = tip(n, d, fall); q.y += hinge;
      float along = max(dot(q.xz, d), 0.0),
        ground = along * cos(end) / max(sin(end), 0.2) + hinge * min(1.0, along / max(floor(iD.w) * 0.125, 1.0)) + 0.03
        + 0.22 * m.y;
      q.y = mix(q.y, max(q.y, ground), smoothstep(0.6, 1.0, u)); p = q;
    }
  } else if (iC.w < 0.0) {
    float s = max(t - iC.z, 0.0), k = -iC.w * exp(-s * 2.4); p.xz += d * sin(s * 12.0 + up * 0.18) * k * pow(up, 1.35) * 0.02;
    if (leaf) p += (vec3(sin(s * 31.0 + ph), cos(s * 27.0 + ph * 1.7), sin(s * 23.0 + ph * 2.3)) * 0.12) * k * sw.x;
  }
  else if (iC.z != 0.0) { p = tip(p, d, iC.z); n = tip(n, d, iC.z); }
  float calm = 1.0 - smoothstep(0.2, 1.2, fall); vec2 g = windSway(vec3(iA.x, 0.0, iA.z)); p.xz += g * pow(up * 0.0625, 1.6) * 0.32 * calm;
  if (sw.x > 0.0) {
    vec2 g2 = windSway(vec3(iA.x + p.x + sw.z * 9.0, 0.0, iA.z + p.z)); float k = sw.x * min(0.26, 0.05 + up * 0.03);
    p.xz += g2 * k; p.y -= dot(g2, g2) * k * 0.25;
  }
  if (sw.y > 0.0) p += vec3(sin(t * 6.3 + ph + p.x * 3.0), sin(t * 7.9 + ph * 1.7 + p.z * 3.0), cos(t * 5.7 + ph * 2.3)) * sw.y
    * 0.022 * (0.25 + uWind.z * (0.6 + uWind.w));
  if (leaf && uWeather.x > 0.02) p.y -= sw.x * uWeather.x * 0.16 * min(1.0, up * 0.3); // snow load
  // brushed aside
  if (leaf && p.y < 2.4 && kind > 15.5) {
    vec2 o = p.xz + iA.xz - uPlayerP.xz;
    float l = max(length(o), 0.05), k = smoothstep(1.35, 0.4, l) * step(abs(uPlayerP.y - iA.y), 1.5) * min(1.0, up * 1.6);
    p.xz += o / l * k * 0.45; p.y *= 1.0 - 0.4 * k;
  }
  // herbs disappear under it
  if (kind > 21.5 && kind < 32.5 && kind != 23.0 && kind != 31.0) p.y *= 1.0
    - uWeather.x * (kind == 22.0 || kind == 24.0 || kind == 28.0 || kind > 29.5 ? 0.9 : 0.4);
  vgPos = p + iA.xyz; vgNor = normalize(n); vWP = vgPos; vKind = kind; vTex = vec4(uv, m.x, m.z);
#ifdef DEPTH_ONLY
  vColW.a = kind > 18.5 && kind < 25.5 && kind != 22.0 ? uSeason.y : 0.0;
#else
  if (leaf) vFade.x = min(vFade.x, smoothstep(0.4, 1.5, distance(vgPos, uVegCam.xyz))); // twigs right in front of the lens give way
  vSun = vec2(smoothstep(iD.y - 3.5, iD.y + 2.5, p.y), 1.0 - 0.26 * iD.z * smoothstep(11.0, 0.0, p.y));
  float tone = mix(0.78, 1.2, fract(seed * 7.7)) * mix(0.85, 1.14, m.y); vec4 pr; vec3 ca, cb, cw, cx;
  // coming down shakes the snow off
  if (leaf) {
    plantColour(kind, seed, iA.xz, ca, cb, cw, cx, pr); ca = nightEye(ca); cb = nightEye(cb); cw = nightEye(cw); cx = nightEye(cx); vColA = vec4(ca * tone, pr.x);
    vColB = vec4(cb * tone, pr.y); vColW = vec4(cw, pr.z); vColX = vec4(cx, pr.w * (1.0 - 0.8 * smoothstep(0.3, 1.3, fall)));
  }
  else if (kind > 8.5) {
    vColA = vec4(m.y < 0.4
      ? mix(mix(vec3(0.5, 0.035, 0.022), vec3(0.5, 0.33, 0.05), smoothstep(0.1, 0.32, m.y + (seed - 0.5) * 0.15)),
      vec3(0.2, 0.27, 0.05), uSeason.w) : m.y < 0.6 ? vec3(0.42, 0.13, 0.03) : m.y < 0.8 ? vec3(0.26, 0.13, 0.06)
      : vec3(0.62, 0.55, 0.42), 0.1);
    vColB = vec4(0.0, 0.25, 0.0, 0.25);
  }
  else {
    vTex.xy = uv * vec2(8.0, 32.0); vColA = vec4(vec3(mix(0.84, 1.16, fract(seed * 7.7))), (iC.w > 0.0 || slot > 2.5) && dist < 40.0 ? 1.0 : 0.0);
    vColB = vec4(palMoss(), 0.0);
    vColW = vec4(palNeedles(), seed);
  }
#endif
}
`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D uLeafA, uLeafB, uGrain; uniform mediump sampler2DArray uBark; uniform vec2 uLeafSize;
varying vec4 vTex, vColA, vColB, vColW, vColX; varying vec3 vWP; varying vec2 vSun; flat varying vec2 vFade; flat varying float vKind;
${GLSL_DITHER}
${GLSL_LEAF_TEX}
`;

const LIGHT_PARS = /* glsl */ `
varying vec3 vViewPosition; struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
float vgAO = 1.0, vgWrap = 0.0, vgHill = 1.0, vgLeaf = 0.0; vec3 vgThrough = vec3(0.0);
${GLSL_LEAF_LIGHT}
void RE_Direct_Lambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
  const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material,
  inout ReflectedLight reflectedLight) {
#if NUM_DIR_LIGHTS > 0
  reflectedLight.directDiffuse += leafLight(material.diffuseColor, vgThrough, vgWrap, vgAO, geometryNormal, geometryViewDir,
    directLight.direction, directLight.color, directionalLights[0].color * vgHill);
#endif
}
void RE_IndirectDiffuse_Lambert(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal,
  const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material,
  inout ReflectedLight reflectedLight) {
  reflectedLight.indirectDiffuse += (vgLeaf > 0.5 ? leafSky(irradiance, vgHill) : irradiance) * vgAO
    * BRDF_Lambert(material.diffuseColor + vgThrough * 0.3);
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;
const SURFACE = /* glsl */ `
float haze = 0.0, speck = 1.0; bool leaf = vKind > 15.5;
if (!leaf && faded(vFade, ign(gl_FragCoord.xy))) discard;
vec3 vN = normalize(vNormal); vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
float ao = (leaf ? leafAO(vTex.z) : vTex.z) * vSun.y, snow = uWeather.x; vgAO = ao;
if (leaf) {
  bool broad = vKind > 18.5 && vKind < 21.5; float mip;
  vec4 g, t = leafTex(vTex.xy, broad ? 0.04 : 0.24, mip, g), nb = textureGrad(uLeafB, vTex.xy, g.xy, g.zw);
  if (faded(vFade, fract(t.b * 3.7 + vTex.w * 5.3))) discard;
  if (vKind == 26.0 && t.b > 0.95 + 1.6 * vWP.y) discard; // reeds: fewer and fewer blades reach down into the clear water, where their packed feet would show as a sheet
  float isLeaf = smoothstep(0.25, 0.85, t.g), isPetal = 1.0 - smoothstep(0.12, 0.3, abs(t.g - 0.5));
  isLeaf = max(max(isLeaf, isPetal), (broad ? smoothstep(0.7, 2.0, mip) : 0.0));
  // bare twigs too fine to draw become a haze
  float gone = smoothstep(vColW.a - 0.12, vColW.a + 0.12, t.b + (vColW.a > 0.96 ? -0.5 : 0.0) + (vColW.a < 0.02 ? 1.0 : 0.0));
  haze = step(0.9, vColW.a) * smoothstep(1.5, 2.8, mip); t.a = mix(t.a * mix(1.0, gone, isLeaf), t.a * 0.17, haze);
  isLeaf *= 1.0 - haze; speck = grit(vTex.xy * uLeafSize, mip);
  float pad = nb.a * smoothstep(0.12, 0.75, snow) * vColX.a, hold = clamp(dot(vN, upV) * 0.75 + 0.55, 0.0, 1.0);
  pad = smoothstep(0.62 - 0.4 * snow * hold, 0.9 - 0.3 * snow * hold, pad + t.r * 0.12);
  t.a = max(t.a, pad * smoothstep(0.15, 0.6, nb.a) * min(1.0, t.a * 2.2 + 0.25));
  diffuseColor.a = t.a; float tone = t.r * 2.0;
  if (vKind < 18.5) tone *= mix(0.55, 1.25, smoothstep(0.15, 1.0, tone));
  vec3 col = mix(vColA.rgb, vColB.rgb, t.b) * tone, wood = mix(vColW.rgb, vColX.rgb, smoothstep(0.82, 0.97, t.b)) * t.r * 2.0;
  wood = mix(wood, vec3(0.62, 0.64, 0.68), snow * smoothstep(0.35, 0.75, t.r + (speck - 0.5) * 0.12) * 0.6); // hoar frost sits on the upper side
  col = mix(mix(wood, mix(vColW.rgb * 1.7, vec3(0.44, 0.43, 0.45), snow * 0.7), haze), mix(col, vColX.rgb * t.r * 2.0, isPetal), isLeaf);
  vgThrough = col * vec3(1.65, 1.5, 1.12) * vColA.a * isLeaf * (1.25 - nb.b) * (1.0 - pad); vgLeaf = 1.0; vgWrap = vColB.a;
  vgAO = ao * mix(0.7, 1.0, smoothstep(0.1, 0.62, t.r));
  col = mix(col, vec3(0.8, 0.84, 0.9) * mix(0.8, 1.0, smoothstep(0.3, 0.9, nb.a)), pad); diffuseColor.rgb = col;
#ifdef FINE
  if (mip < 3.2) {
    vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition); vec2 s0 = dFdx(vTex.xy), s1 = dFdy(vTex.xy);
    vec3 T = q0 * s1.y - q1 * s0.y, B = q1 * s0.x - q0 * s1.x;
    float dt = s0.x * s1.y - s1.x * s0.y, l = max(dot(T, T), dot(B, B));
    if (l > 0.0) {
      vec2 e = (nb.rg * 2.0 - 1.0) * sign(-dt) * inversesqrt(l) * smoothstep(3.2, 1.5, mip) * (1.0 - pad);
      vN = normalize(vN + (T * e.x + B * e.y) * 0.85);
    }
  }
#endif
  vN = normalize(mix(vN, upV, pad * 0.6));
} else if (vKind < 7.5) {
  // the inside of a broken trunk is raw wood. Only there: on a branch thinner than a pixel the back shows through as a white speck
  float L = gl_FrontFacing || vColA.a < 0.5 ? floor(vKind + 0.5) : 7.0; vec4 t = texture(uBark, vec3(vTex.xy, L));
  // pines redden higher up
  vec3 col = t.rgb * t.rgb * vColA.rgb; float h = t.a;
  if (L == 1.0) col *= mix(vec3(0.78, 0.9, 1.0), vec3(1.3, 1.0, 0.8), smoothstep(5.0, 15.0, vTex.y));
#ifdef FINE
  float dist = length(vViewPosition);
  if (dist < 26.0) {
    vec2 dx = dFdx(vTex.xy), dy = dFdy(vTex.xy);
    float hx = textureGrad(uBark, vec3(vTex.xy + dx, L), dx, dy).a - h,
      hy = textureGrad(uBark, vec3(vTex.xy + dy, L), dx, dy).a - h;
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, vN), r2 = cross(vN, px);
    float det = dot(px, r1) * (gl_FrontFacing ? 1.0 : -1.0); vec3 gr = sign(det) * (hx * r1 + hy * r2) * 0.03;
    vec3 nn = normalize(abs(det) * vN - gr); vN = normalize(mix(vN, nn, smoothstep(26.0, 12.0, dist)));
  }
#endif
  // moss: in cushions on the tops of logs, round the feet of trunks and up their north side, out of the furrows first
  // (normalised first: on a trunk thinner than a pixel the raw normal is read from beyond its edge, grows without limit and sprinkled it with snow)
  vec3 wn = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz), bw = wn * wn;
  vec4 g1 = texture(uGrain, vWP.zy * 0.43) * bw.x + texture(uGrain, vWP.xz * 0.43) * bw.y + texture(uGrain, vWP.xy * 0.43) * bw.z;
  float facing = dot(vN, upV), n = g1.r, n2 = texture(uGrain, vec2(vWP.x + vWP.z, vWP.y) * 3.7).b, base = exp(-max(0.0, vTex.y - 0.7) * 4.5) * step(0.01, vTex.w); // the ground lies 0.7 m up the bark
  float moss = smoothstep(0.5, 0.66, vTex.w * (0.3 + 0.8 * max(facing, 0.0) - 0.35 * wn.z) + base * (0.62 - 0.14 * wn.z) + (n - 0.5) * 1.7
    + (g1.b - 0.5) * 0.3 + (0.5 - h) * 0.45);
  vec3 mc = vColB.rgb * (0.4 + 0.85 * n2) * mix(vec3(0.62, 0.8, 0.62), vec3(1.05, 1.0, 0.7), g1.b) * (0.7 + 0.6 * h); col = mix(col, mc, moss * 0.85);
  vgWrap = moss * 0.3; vgAO *= mix(0.62 + 0.38 * smoothstep(0.1, 0.6, h), 0.9, moss);
  float sn = smoothstep(0.35, 0.6, snow * (1.15 + 0.62 * base) - (1.0 - clamp(facing, 0.0, 1.0)) * 1.05 + (n - 0.5) * 0.35 + (h - 0.5) * 0.12);
  col = mix(col, vec3(0.8, 0.84, 0.9), sn); vN = normalize(mix(vN, upV, sn * 0.5)); vgAO = mix(vgAO, 1.0, sn * 0.7);
  diffuseColor = vec4(col, 1.0);
} else if (vKind < 8.5) { // granite laid on from three sides, then streaks, lichens, moss and snow
  vec3 wn = normalize(vec3(dot(vN, viewMatrix[0].xyz), dot(vN, viewMatrix[1].xyz), dot(vN, viewMatrix[2].xyz))),
    bw = pow(abs(wn), vec3(5.0)), q = vWP + vec3(vColW.a * 7.0);
  bw /= bw.x + bw.y + bw.z; mat2 M = mat2(0.79, 0.61, -0.61, 0.79); vec2 qx = q.zy, qy = M * q.xz, qz = q.xy;
  vec4 g = texture(uBark, vec3(qx * vec2(0.9, 0.45), 8.0)) * bw.x + texture(uBark, vec3(qy * vec2(0.9, 0.45), 8.0)) * bw.y
    + texture(uBark, vec3(qz * vec2(0.9, 0.45), 8.0)) * bw.z;
  vec4 n1 = texture(uGrain, M * qx * 0.17) * bw.x + texture(uGrain, M * qy * 0.17) * bw.y
    + texture(uGrain, M * qz * 0.17) * bw.z,
    n2 = texture(uGrain, M * qx * 1.07) * bw.x + texture(uGrain, M * qy * 1.07) * bw.y + texture(uGrain, M * qz * 1.07) * bw.z;
  float fz = n2.b - 0.5;
  vec3 col = g.rgb * g.rgb * mix(vec3(0.82, 0.84, 0.88), vec3(1.2, 1.12, 1.02), n1.r) * vColA.rgb;
  float run = smoothstep(0.5, 0.72, texture(uGrain, vec2((q.x + q.z) * 0.55, q.y * 0.06)).r) * (1.0 - abs(wn.y));
  col *= 1.0 - 0.45 * run; vgAO *= 0.6 + 0.4 * smoothstep(0.15, 0.5, g.a);
  float pale = smoothstep(0.55, 0.61, n2.r + fz * 0.35 + (n1.r - 0.5) * 0.3 + wn.y * 0.03),
    dark = smoothstep(0.38, 0.33, n2.r + fz * 0.4 - (n1.a - 0.4) * 0.12),
    rust = smoothstep(0.6, 0.66, n1.r) * smoothstep(0.5, 0.58, n2.r + fz * 0.5);
  col = mix(col, vec3(0.05, 0.05, 0.045), dark * 0.6);
  col = mix(col, mix(vec3(0.3, 0.32, 0.25), vec3(0.42, 0.43, 0.36), n2.b), pale * 0.62);
  col = mix(col, vec3(0.36, 0.17, 0.035), rust * 0.6);
  float edge = wn.y * 0.6 + (n1.r - 0.5) * 1.7 + (n2.r - 0.5) * 0.55 + fz * 0.3, moss = smoothstep(0.56, 0.68, edge);
  col = mix(col, vColB.rgb * (0.35 + 1.25 * n2.b) * vec3(1.1, 1.0, 0.75), moss * 0.94); vgWrap = moss * 0.35;
  vgAO *= 1.0 - 0.45 * smoothstep(0.46, 0.57, edge) * (1.0 - moss);
#ifdef FINE
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, vN), r2 = cross(vN, px);
  float hh = g.a * 0.03 + moss * (0.02 + n2.b * 0.012) + pale * 0.002, det = dot(px, r1),
    fd = smoothstep(26.0, 9.0, length(vViewPosition));
  vN = normalize(abs(det) * vN - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2) * fd);
#endif
  float sn = smoothstep(0.3, 0.55, snow * 1.2 - (1.0 - clamp(wn.y, 0.0, 1.0)) * 1.1 + (n2.r - 0.5) * 0.4);
  col = mix(col, vec3(0.8, 0.84, 0.9), sn); vN = normalize(mix(vN, upV, sn * 0.5)); diffuseColor = vec4(col, 1.0);
} else {
  diffuseColor = vec4(vColA.rgb * (0.75 + 0.5 * texture(uGrain, vTex.xy * vec2(0.6, 1.4) + vColB.y).r), 1.0); vgWrap = 0.25;
  vgAO *= 0.75 + 0.25 * vTex.y; float sn = smoothstep(0.4, 0.7, snow * vN.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), sn);
}
if (vWP.y < 0.0) { // what stands in the lake sinks into its brown, pale things most of all
  vec3 tea = exp(vWP.y * vec3(1.5, 2.5, 4.0)) / (1.0 + 4.0 * max(diffuseColor.r, diffuseColor.g)); diffuseColor.rgb *= tea; vgThrough *= tea;
}
`;

/** Crisp edges where there is multisampling to draw them with, plain cut-outs elsewhere. Haze is thin by nature: without multisampling it becomes a sprinkle. */
const CUTOUT = /* glsl */ `
#ifdef ALPHA_TO_COVERAGE
{
  float a = diffuseColor.a; diffuseColor.a = max(smoothstep(alphaTest, alphaTest + fwidth(a), a), a * haze);
  if (diffuseColor.a <= 0.02) discard;
}
#else
if (diffuseColor.a < alphaTest && diffuseColor.a * haze <= speck) discard;
#endif
`;

/** The ground module keeps one map of the shadows of the hills and patches it into every lit material of three's. Shaders of our own borrow the same function. */
export function hillShade() {
  const m = /uniform sampler2D tHillShade;[^\n]*/.exec(THREE.ShaderChunk.lights_pars_begin);
  return m
    ? { glsl: m[0], uniforms: { tHillShade: THREE.ShaderLib.lambert.uniforms.tHillShade } }
    : { glsl: 'float hillLight(vec3 wp){ return 1.0; }', uniforms: {} };
}
/** Direct light: hills come from that map, nearby trees from the shadow map, and beyond its edge the forest is as dark as it is dense. */
const lightLoop = () => {
  const L = THREE.ShaderChunk.lights_fragment_begin, info = 'getDirectionalLightInfo( directionalLight, directLight );', hills = L.includes('hillLight(');
  return (
    /* glsl */ `
float woods = mix(0.14, 1.0, vSun.x);${hills ? ' vgHill = hillLight(vWP);' : ''}
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{
  vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; vec2 e = min(c.xy, 1.0 - c.xy);
  woods = mix(woods, 1.0, smoothstep(0.0, 0.07, min(e.x, e.y)) * step(c.z, 1.0));
}
#endif
` + L.replace(info, info + ' directLight.color *= woods;')
  );
};
/** Index buffer shared by everything that is made of quads. */
let quadIndex = null;
export function quads(n) {
  if (!quadIndex || quadIndex.count < n * 6) {
    const a = new Uint32Array(Math.max(n, 256) * 6);
    for (let i = 0; i < a.length / 6; i++) {
      const v = i * 4;
      a.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
    }
    quadIndex = new THREE.BufferAttribute(a, 1);
  }
  return quadIndex;
}

export function vegMaterials(G, tex) {
  const fine = G.quality.tier !== 'low',
    uniforms = {
      uStore: tex.store,
      uVegCam: tex.uVegCam,
      uLodR: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1e6, 2e6)) },
      uLeafA: tex.leafA,
      uLeafB: tex.leafB,
      uBark: tex.bark,
      uGrain: tex.grain,
      uLeafSize: tex.leafSize,
    };
  const main = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: G.quality.msaa > 0 });
  if (fine) main.defines = { FINE: 1 };
  main.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <beginnormal_vertex>', 'vegVertex(); vec3 objectNormal = vgNor;')
      .replace('#include <begin_vertex>', 'vec3 transformed = vgPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + (G.scene?.fog ? '' : GLSL_GLOBALS))
      .replace('#include <lights_lambert_pars_fragment>', LIGHT_PARS)
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <alphatest_fragment>', CUTOUT)
      .replace('#include <lights_fragment_begin>', lightLoop())
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = vN; vec3 nonPerturbedNormal = vN;');
  };
  main.customProgramCacheKey = () => 'veg' + fine;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, alphaTest: 0.4 });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    for (const k in G.u) s.uniforms[k] = G.u[k];
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n#define DEPTH_ONLY\n' + VERT_PARS)
      .replace('#include <begin_vertex>', 'vegVertex(); vec3 transformed = vgPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace(
        '#include <map_fragment>',
        'if (vKind > 15.5) { float mip; vec4 g, t = leafTex(vTex.xy, 0.24, mip, g); diffuseColor.a = vColW.a > 0.5 && t.g > 0.4 ? 0.0 : t.a; }',
      );
  };
  depth.customProgramCacheKey = () => 'vegDepth';
  return { main, depth, uniforms };
}
