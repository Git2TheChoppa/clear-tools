// One material for every person and everything they wear, carry or have in plaster. A vertex knows which surface it is (rig.js REGIONS);
// who it belongs to (colours, build, age, patterns) comes from extra texels at the end of that person's bone texture.
import * as THREE from 'three';
import { GLSL_GLOBALS } from '../../render/globals.js';
import { noiseTexture } from '../../render/noisetex.js';
import { atlasPixels, SIZE, TILES } from './atlas.js';
import { BONES, FRAMES, PATTERNS, REGIONS, SLOTS, SHOULDER, ARM_DIR, CHIN, EARS, EYE } from './rig.js';
import { MORPH_SCALE } from './mesh.js';

export const DATA_AT = BONES.length * 4;
/** Person texels after the colour slots. */
export const INFO = { build: SLOTS.length, face: SLOTS.length + 1, style: SLOTS.length + 2, bend: SLOTS.length + 3, misc: SLOTS.length + 4, count: SLOTS.length + 5 };
const id = (n) => REGIONS.findIndex((r) => r.n === n), f = (x) => (Number.isInteger(x) ? x + '.0' : String(+x.toFixed(6))), def = (list, p) => list.map((n, i) => `#define ${p}${n.toUpperCase()} ${i}`).join('\n');

function regionTexture() {
  const W = REGIONS.length, d = new Float32Array(W * 4 * 4); REGIONS.forEach((r, i) => { const t = r.tile && TILES[r.tile], put = (row, v) => d.set(v, (row * W + i) * 4); put(0, [...r.rgb, r.slot ? SLOTS.indexOf(r.slot) : -1]); put(1, [r.rough, PATTERNS.indexOf(r.pat), r.spec, r.bump]); put(2, t ? t.px.map((v) => v / SIZE) : [0, 0, 0, 0]); put(3, [FRAMES.indexOf(r.frame), t ? t.v0 : 0, t ? t.v1 : 1, t ? t.span : 1]); });
  const x = new THREE.DataTexture(d, W, 4, THREE.RGBAFormat, THREE.FloatType); x.needsUpdate = true; return x;
}
function reliefTexture(G) { const t = new THREE.DataTexture(atlasPixels(), SIZE, SIZE, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, G.quality.aniso || 4); t.needsUpdate = true; return t; }

const HEAD_V = /* glsl */`
attribute vec4 aMat, m0, m1, m2, n0, n1, n2;
vec4 person(int i){ int w = textureSize(boneTexture, 0).x, j = ${DATA_AT} + i; return texelFetch(boneTexture, ivec2(j % w, j / w), 0); }
`;
const MORPH_V = /* glsl */`{ vec3 bld = person(${INFO.build}).xyz; transformed += (m0.xyz * bld.x + m1.xyz * bld.y + m2.xyz * bld.z) * ${f(MORPH_SCALE)};
  // a hat presses the hair flat
  float hl = person(${INFO.misc}).w; if (hl != 0.0 && int(aMat.x + 0.5) == ${id('hair')}) { float k = smoothstep(-0.02, 0.004, position.y - ${f(CHIN)} + (position.z - ${f(EARS)}) * 0.1 - hl); transformed.xz = mix(transformed.xz, transformed.xz * vec2(0.91, 0.915) + vec2(0.0, 0.0008), k); transformed.y -= 0.012 * k * smoothstep(0.19, 0.25, position.y - ${f(CHIN)}); } }`;

const VERT = /* glsl */`
uniform highp sampler2D uReg; uniform vec4 uWind, uClock;
flat varying vec4 vBase, vSurf, vTile, vRect, vFace, vMisc; flat varying vec3 vHairCol; varying vec4 vCloth; varying vec3 vRest, vRestN; varying vec2 vShade;
vec4 region(int r, int row){ return texelFetch(uReg, ivec2(r, row), 0); }
// Same unrolling as clothCoords() in rig.js: degrees round the part, metres along it.
vec2 unroll(int fr, vec3 p){ float ax = abs(p.x);
  if (fr == 1) return vec2(degrees(atan(p.x, -p.z)), p.y); if (fr == 4) return vec2(degrees(atan(p.x, ${f(EARS)} - p.z)), p.y);
  if (fr == 2) { vec2 q = vec2(ax, p.y) - vec2(${f(SHOULDER[0])}, ${f(SHOULDER[1])}); return vec2(degrees(atan(dot(q, vec2(${f(-ARM_DIR[1])}, ${f(ARM_DIR[0])})), ${f(SHOULDER[2])} - p.z)), dot(q, vec2(${f(ARM_DIR[0])}, ${f(ARM_DIR[1])}))); }
  if (fr == 3) { float k = 0.9 - p.y; return vec2(degrees(atan(ax - 0.098 - 0.025 * k, 0.008 + 0.0086 * k - p.z)), p.y); } return p.xy; }
`;

const FRAG = /* glsl */`
uniform sampler2D uAtlas, uNoise; uniform highp sampler2D uReg;
#ifndef USE_FOG
${GLSL_GLOBALS}
#endif
flat varying vec4 vBase, vSurf, vTile, vRect, vFace, vMisc; flat varying vec3 vHairCol; varying vec4 vCloth; varying vec3 vRest, vRestN; varying vec2 vShade;
${def(PATTERNS, 'P_')}
float hu(float n){ return fract(sin(n) * 43758.5453); }
vec4 nz(vec2 p){ return texture2D(uNoise, p); }
vec3 gGrad; float gRough, gMetal, gFluo, gRetro, gHair, gSkin, gFuzz, gEmit; vec3 gScatter;
// Break-up pattern: soft leaf masses, twigs on top.
vec3 camo(vec3 base, vec2 p, float seed){ p += seed * 3.7; vec2 w = (nz(p * 0.9).rg - 0.5) * 0.22 + (nz(p * 4.3).rg - 0.5) * 0.06; float a = nz(p * 1.15 + w).r, b = nz(p.yx * 1.7 + 0.31 - w).r, c = nz(p * 2.6 + w * 2.0 + 0.7).r, tw = nz(p * vec2(1.6, 0.8) + w).a; float l = dot(base, vec3(0.3, 0.5, 0.2));
  vec3 col = base; col = mix(col, l * vec3(2.3, 1.75, 1.0) + 0.012, smoothstep(0.5, 0.53, b) * 0.85); col = mix(col, base * vec3(0.38, 0.42, 0.36), smoothstep(0.52, 0.545, a)); col = mix(col, l * vec3(0.42, 0.3, 0.2), smoothstep(0.585, 0.605, c)); col = mix(col, vec3(l * 0.22), smoothstep(0.62, 0.72, tw) * 0.8); return col; }
vec3 plaid(vec3 a, vec3 b, vec2 q){ vec2 fw = fwidth(q) + 1e-4, s = smoothstep(vec2(0.25) - fw, vec2(0.25) + fw, abs(fract(q) - 0.5)); float k = (s.x + s.y) * 0.5; float tw = 0.5 + 0.5 * sin((q.x + q.y) * 190.0); return mix(a, b, clamp(k + (k > 0.2 && k < 0.8 ? (tw - 0.5) * 0.35 * clamp(1.0 - fw.x * 40.0, 0.0, 1.0) : 0.0), 0.0, 1.0)); }
`;

const COLOR = /* glsl */`
{
  int pat = int(vSurf.y + 0.5); float style = vMisc.x, seed = vMisc.y; vec3 c = vBase.rgb; vec2 met = vec2(vCloth.x * vCloth.z, vCloth.y); vec3 an = abs(vRestN); vec2 tri = an.x > an.y && an.x > an.z ? vRest.zy : an.y > an.z ? vRest.xz : vRest.xy; if (vCloth.z == 0.0) met = tri;
  float px = max(length(fwidth(met)), 1e-5), near = 1.0 - smoothstep(0.0006, 0.0022, px); gGrad = vec3(0.0); gRough = vSurf.x; gMetal = 0.0; float bare = step(vBase.a, -0.5); gFluo = max(vBase.a, 0.0); gRetro = 0.0; gHair = 0.0; gSkin = 0.0; gFuzz = 0.0; gEmit = 0.0; float cav = 1.0, mask = 0.0;
  if (vRect.z > 0.0) { vec2 uv = vRect.xy + vec2(clamp(vCloth.x / (360.0 * vTile.w) + 0.5 / vTile.w, 0.002, 0.998), clamp((vCloth.y - vTile.y) / (vTile.z - vTile.y), 0.004, 0.996)) * vRect.zw; vec4 t = texture2D(uAtlas, uv); gGrad.xy = (t.rg - 0.50196) * 2.5 * vSurf.w * vMisc.z; cav = mix(1.0, t.b, min(1.0, vMisc.z)); mask = t.a; if (pat == P_UNIFORM && vCloth.w > 10.0) { float shirt = smoothstep(1.09, 1.12, vCloth.y); gGrad *= shirt; cav = mix(1.0, cav, shirt); mask *= shirt; } }
  vec4 n1 = nz(met * 3.1 + seed), n2 = nz(met * 17.0 + seed * 2.0);
  if (pat == P_CLOTH || pat == P_WAIST || pat == P_UNIFORM) {
    float cr = nz(met * 5.0 + seed).r; vec2 e = vec2(0.006, 0.0); gGrad.xy += vec2(nz((met + e.xy) * 5.0 + seed).r - cr, nz((met + e.yx) * 5.0 + seed).r - cr) * 0.75 * vSurf.w;
    if (style > 0.5 && style < 1.5) c = plaid(c, vHairCol, vCloth.w > 0.0 ? vec2(vCloth.x / 360.0 * vCloth.w, vCloth.y * 9.5) : tri * 9.5);
    else if (style > 1.5 && style < 2.5) c = camo(c, met, seed);
    else if (style > 2.5 && style < 3.5) { float fade = mask * 0.9 + n1.r * 0.35 - 0.1; float tw = sin((met.x + met.y) * 2100.0); c = mix(c, c * 1.9 + 0.035, clamp(fade, 0.0, 1.0)) * (1.0 + 0.22 * tw * near); mask = 0.0; }
    else if (style > 3.5) { vec2 q = met * 7.5, i = floor(q); vec3 fl = vec3(0.0); for (int k = 0; k < 4; k++) { vec2 o = i + vec2(k & 1, k >> 1), h = vec2(hu(dot(o, vec2(12.9, 78.2)) + seed), hu(dot(o, vec2(39.3, 11.1)) + seed)), d = q - o - h * 0.7 - 0.15; float a = atan(d.y, d.x) + h.x * 6.0, r = length(d) / (0.33 + 0.1 * cos(a * 5.0)); float s = smoothstep(1.0, 0.94, r); c = mix(c, mix(vec3(0.75, 0.68, 0.5), vHairCol, step(0.5, h.y)) * (0.8 + 0.4 * r), s); c = mix(c, vec3(0.8, 0.5, 0.05), smoothstep(0.24, 0.2, r)); } }
    c *= 0.84 + 0.32 * n1.r; c *= 1.0 + (n2.b - 0.5) * 0.35 * near; c *= mix(0.62, 1.0, cav); if (mask > 0.3 && abs(vCloth.w - 5.0) > 0.5) { gMetal = 0.6; gRough = 0.4; c = vec3(0.16, 0.13, 0.09); } gFuzz = 0.55;
    if (pat == P_WAIST && vRest.y > 0.999 && vRest.y < 1.0385) { vec2 b = vec2(abs(met.x), abs(vRest.y - 1.0188)); float hole = step(abs(met.x - 0.05), 0.024) * step(length(vec2(fract((met.x - 0.05) / 0.016 + 0.5) - 0.5, (vRest.y - 1.0188) / 0.016)), 0.16); c = vec3(0.04, 0.021, 0.012) * (0.75 + 0.5 * n1.r) * (1.0 - 0.75 * hole) * mix(0.7, 1.0, cav); gRough = 0.5; gFuzz = 0.0; gMetal = 0.0; if (b.x < 0.026 && (b.x > 0.02 || b.y > 0.0145)) { c = vec3(0.42, 0.36, 0.24); gMetal = 0.72; gRough = 0.35; } }
    if (pat == P_UNIFORM) { // badge and name plate on the chest, a patch on each shoulder
      if (vCloth.w > 10.0) { vec2 b = met - vec2(-0.134, 1.367); float w = 0.0165 * sqrt(clamp((b.y + 0.023) / 0.023, 0.0, 1.0)); vec2 pl = abs(met - vec2(0.134, 1.357)); if (abs(b.x) < w && b.y < 0.0145) { gMetal = 0.72; gRough = 0.32; gFuzz = 0.0; c = vec3(0.62, 0.42, 0.13) * (length(b) < 0.0085 ? 0.45 : 1.0); } else if (max(pl.x - 0.027, pl.y - 0.0065) < 0.0) { gFuzz = 0.0; gRough = 0.4; c = max(abs(fract(met.x * 190.0) - 0.5) * 0.02 - 0.004, pl.y - 0.0028) < 0.0 && pl.x < 0.021 ? vec3(0.6, 0.55, 0.4) : vec3(0.07, 0.035, 0.018); } }
      else { vec2 b = vec2((vCloth.x - 90.0) * vCloth.z, vCloth.y - 0.105); float r = length(b * vec2(1.0, 0.86)); if (r < 0.034) { gGrad *= 0.3; c = r > 0.03 ? vec3(0.5, 0.33, 0.06) : b.y > 0.017 ? vec3(0.09, 0.14, 0.05) : abs(b.x) < (b.y + 0.021) * 0.42 * (0.72 + 0.4 * fract((b.y + 0.021) * 75.0)) ? vec3(0.03, 0.075, 0.03) : vec3(0.5, 0.52, 0.47); } }
    }
  } else if (pat == P_VEST) {
    float cr = nz(met * 4.0 + seed).r; vec2 e = vec2(0.008, 0.0); gGrad.xy += vec2(nz((met + e.xy) * 4.0 + seed).r - cr, nz((met + e.yx) * 4.0 + seed).r - cr) * 0.9; vec2 mesh2 = sin(met * 1500.0); c *= (0.93 + 0.14 * n1.r) * (1.0 + 0.12 * mesh2.x * mesh2.y * near) * mix(0.72, 1.0, cav); gFuzz = 0.2;
    if (abs(vCloth.x) > 160.0 && vCloth.y > 1.16 && vCloth.y < 1.285) { if (mask > 0.5) { c = vec3(0.74, 0.7, 0.55); gFluo = 0.0; } else if (mask > 0.16) { c = vec3(0.03); gFluo = 0.0; } } // licence number, pinned to the back
    else if (mask > 0.01) { float k = smoothstep(0.35, 0.65, mask); c = mix(c, vec3(0.4, 0.41, 0.42) * (0.9 + 0.2 * n2.b), k); gFluo *= 1.0 - k; gRetro = k; gRough = mix(gRough, 0.45, k); }
  } else if (pat == P_SKIN) {
    float d = vCloth.x, y = vCloth.y; vec4 t = vec4(0.0); vec2 fu = vec2(d / 201.6 + 0.5, (y - ${f(CHIN)}) / 0.21); if (abs(fu.x - 0.5) < 0.49 && fu.y > 0.005 && fu.y < 0.995) t = texture2D(uAtlas, vec2(${TILES.face.px.map((v) => f(v / SIZE)).slice(0, 2).join(',')}) + fu * vec2(${TILES.face.px.map((v) => f(v / SIZE)).slice(2).join(',')}));
    float blood = clamp(t.a * (0.55 + 0.9 * vFace.y) + smoothstep(76.0, 92.0, abs(d)) * smoothstep(1.634, 1.65, y) * smoothstep(1.71, 1.69, y) * 0.55 + (n1.r - 0.5) * 0.5, 0.0, 1.3); vec3 sk = c * (0.93 + 0.14 * n2.r); sk = mix(sk, sk * vec3(1.06, 0.74, 0.66), blood); sk = mix(sk, sk * vec3(0.84, 0.6, 0.57), t.b);
    if (vFace.z > 0.01) { float s = nz(vRest.xy * vec2(2.2, 5.5) + vRest.z * 2.0 + seed).r, m = smoothstep(0.47, 0.53, s + (abs(fract((vRest.y * 1.0 + vRest.x * 0.55) * 21.0) - 0.5) - 0.25) * 0.24); vec3 pt = mix(vec3(0.05, 0.062, 0.022), vec3(0.016, 0.015, 0.011), step(0.5, fract(s * 7.0))); sk = mix(sk, pt, m * vFace.z * smoothstep(100.0, 80.0, abs(d)) * 0.92); }
    float gr = 0.55 + 0.9 * nz(met * 46.0).b; sk = mix(sk, mix(vHairCol * 0.7, sk * 0.42, 0.45), clamp(t.g * vFace.x * mix(0.72, gr, near * 0.8), 0.0, 0.92)); sk = mix(sk, vHairCol * 0.75, clamp(t.r * 1.05, 0.0, 0.95) * smoothstep(0.0, 0.3, vFace.w)); c = sk * mix(0.7, 1.0, cav); gSkin = 1.0; gRough = 0.56 - 0.1 * t.a + 0.12 * vFace.x * t.g; gGrad.xy += (nz(met * 30.0).rb - 0.5) * 0.12 * near;
  } else if (pat == P_EYE) {
    vec3 q = vec3(abs(vRest.x) - ${f(EYE[0])}, vRest.y - ${f(CHIN + EYE[1])}, vRest.z - ${f(EARS + EYE[2])}) / 0.0122; float r = length(q.xy), a = atan(q.y, q.x); c = mix(c, c * vec3(1.0, 0.62, 0.55), smoothstep(0.62, 1.0, r) * 0.6); vec3 ir = vHairCol * (0.7 + 0.6 * nz(vec2(a * 0.8, r * 0.35)).a); ir = mix(ir, ir * 0.25, smoothstep(0.36, 0.47, r)); if (q.z < 0.0) { c = mix(c, ir, smoothstep(0.485, 0.45, r)); c = mix(c, vec3(0.004), smoothstep(vMisc.w + 0.03, vMisc.w - 0.01, r)); } c *= 0.82; gRough = 0.09;
  } else if (pat == P_HAIR) {
    float s = nz(vec2(met.x * 30.0, met.y * 2.6) + seed).b, s2 = nz(vec2(met.x * 9.0, met.y * 0.9) + seed).r, s3 = nz(vec2(met.x * 13.0, met.y * 1.3) + seed).a; if (vShade.y < 0.94 && vShade.y * 1.25 < 0.12 + s3 * 0.7 + s * 0.5) discard; c *= 0.62 + 0.5 * s2 + 0.45 * (s - 0.5); gGrad.x += (s - 0.5) * 0.7 + (s2 - 0.5) * 0.5; gHair = 1.0;
  } else if (pat == P_KNIT) {
    float w = vSurf.x > 0.93 ? 0.0075 : 0.0024, seen = 1.0 - smoothstep(0.15, 0.5, px / w), rib = cos(met.x * 6.2832 / w), st = cos(met.y * 7.854 / w + abs(fract(met.x / w) - 0.5) * 6.0); gGrad.x += sin(met.x * 6.2832 / w) * 0.7 * seen; c *= (0.86 + 0.3 * n1.r) * mix(1.0, 0.72 + 0.28 * rib + 0.16 * st, seen) * mix(0.8, 1.0, cav); gFuzz = 0.9;
  } else if (pat == P_HAT) {
    if (style > 1.5 && style < 2.5) c = camo(c, met * 1.2, seed); else if (style > 4.5) { float sd = vCloth.z > 0.0 ? (abs(fract(vCloth.x / 60.0) - 0.5) - 0.5) * -60.0 * vCloth.z : fract((length(vRest.xz - vec2(0.0, ${f(EARS)})) - 0.004) / 0.0085) * 0.0085 - 0.004, ln = smoothstep(0.0011, 0.0002, abs(sd)); c *= 1.0 - 0.45 * ln * near; if (vCloth.z > 0.0) { gGrad.x += clamp(sd * 260.0, -1.0, 1.0) * smoothstep(0.004, 0.0015, abs(sd)) * near; c *= 1.0 - 0.25 * smoothstep(0.0006, 0.0002, abs(abs(sd) - 0.0032)) * step(0.4, fract(vCloth.y * 340.0)) * near; } } c *= (0.86 + 0.26 * n1.r) * (1.0 + (n2.b - 0.5) * 0.3 * near) * mix(0.7, 1.0, cav); gFuzz = 0.4;
  } else if (pat == P_LEATHER) {
    c *= 0.7 + 0.6 * n1.r; c = mix(c, c * 1.7 + 0.012, smoothstep(0.55, 0.8, n2.r) * 0.35); gRough += (n1.a - 0.5) * 0.3; gGrad.xy += (n2.rg - 0.5) * 0.25;
  } else if (pat == P_CAST) {
    c *= 0.9 + 0.14 * n1.r; c = mix(c, vec3(0.3, 0.25, 0.17), smoothstep(0.55, 0.85, n1.a) * 0.22); float row = floor(vCloth.y / 0.0625); vec3 pen = hu(row * 1.7) < 0.34 ? vec3(0.02, 0.05, 0.36) : hu(row * 1.7) < 0.62 ? vec3(0.45, 0.02, 0.03) : vec3(0.02); c = mix(c, pen, smoothstep(0.12, 0.42, mask)) * mix(0.75, 1.0, cav);
  } else if (pat == P_GAUZE) { vec2 w = sin(met * 2400.0); float wrap = fract(met.y / 0.021 + sin(met.x * 14.0) * 0.35); c *= (0.9 + 0.12 * n1.r) * (1.0 + 0.16 * w.x * w.y * near) * (0.72 + 0.28 * smoothstep(0.0, 0.14, wrap)); gGrad.y += (smoothstep(0.0, 0.1, wrap) - smoothstep(0.88, 1.0, wrap)) * 0.25;
  } else if (pat == P_LENS) { if (vBase.r > 0.3) { vec2 q = vec2(abs(vRest.x) - 0.0325, vRest.y - ${f(CHIN + 0.1155)}); vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix); float b = abs(fract(q.x * 13.0 + q.y * 9.0 + V.x * 1.7 + V.z * 1.3 + V.y) - 0.5); if (b > 0.06 && abs(b - 0.13) > 0.018) discard; c = vec3(0.35); gEmit = 0.12; }
  } else if (pat == P_METAL) { gMetal = 0.72; c *= 0.85 + 0.3 * n1.r; gRough += (n2.r - 0.5) * 0.22;
  } else if (pat == P_WOOD) { float g = nz(vec2(vRest.z * 1.3, vRest.y * 9.0 + vRest.x * 5.0)).r, g2 = nz(vec2(vRest.z * 4.0, vRest.y * 42.0)).b; c *= 0.55 + 0.8 * g + 0.35 * (g2 - 0.5); gRough += (g - 0.5) * 0.2;
  } else if (pat == P_STRIP) { float h = vShade.y; vec3 dry = vec3(0.3, 0.21, 0.09), moss = vec3(0.045, 0.06, 0.018), br = vec3(0.065, 0.042, 0.022); c = h < 0.3 ? c * 0.75 : h < 0.55 ? moss : h < 0.78 ? br : dry; c *= 0.6 + 0.8 * fract(h * 37.0); c *= 0.75 + 0.5 * n1.r; gFuzz = 0.5;
  } else if (pat == P_CAMO) { c = camo(c, tri * 1.6, seed); gFuzz = 0.4;
  } else if (pat == P_PAPER) { c *= 0.9 + 0.2 * n1.r;
  } else if (pat == P_STRAW) { float r = length(vRest.xz - vec2(0.0, ${f(EARS)})) + vRest.y * 1.2, w = r * 6.2832 / 0.0062; c *= 0.8 + 0.3 * n1.r; c *= 1.0 + near * (0.2 * sin(w) + 0.12 * sin(atan(vRest.x, vRest.z) * 150.0 + w)); gRough += 0.05;
  } else if (pat == P_CHART) { float h = nz(vRest.xy * 1.6 + 0.2).r * 9.0, l = abs(fract(h) - 0.5), wd = fwidth(h) * 0.8 + 0.03; c = mix(vec3(0.52, 0.6, 0.38), vec3(0.62, 0.6, 0.48), smoothstep(0.4, 0.55, nz(vRest.xy * 1.6 + 0.2).r)); c = mix(c, vec3(0.3, 0.2, 0.1), smoothstep(wd, 0.0, l) * 0.55); vec2 gr = abs(fract(vRest.xy * 14.0) - 0.5); c = mix(c, vec3(0.1, 0.15, 0.4), smoothstep(0.47, 0.49, max(gr.x, gr.y)) * 0.4); float rv = abs(vRest.y - 0.05 * sin(vRest.x * 17.0)); c = mix(c, vec3(0.1, 0.28, 0.5), smoothstep(0.008, 0.005, rv)); if (max(abs(vRest.x) - 0.262, abs(vRest.y) - 0.185) > 0.0) c = vec3(0.68, 0.67, 0.6);
  } else if (pat == P_BARK) { float b = nz(vec2(vRest.z * 2.0, atan(vRest.y, vRest.x) * 0.35)).r, l = smoothstep(0.62, 0.7, nz(vec2(vRest.z * 9.0, atan(vRest.y, vRest.x) * 0.22)).a); c = mix(c, vec3(0.07, 0.045, 0.03), l * 0.8) * (0.7 + 0.6 * b);
  } else if (pat == P_FOOD) { c *= 0.75 + 0.5 * n2.r; c = mix(c, c * 0.45, smoothstep(0.55, 0.75, nz(tri * 9.0).r) * vShade.y);
  } else if (pat == P_SCREEN) { vec2 q = tri * 40.0; c = mix(vec3(0.05, 0.1, 0.18), vec3(0.3, 0.34, 0.36), step(0.55, nz(tri * 6.0).r)); gEmit = 0.9; gRough = 0.12;
  } else if (pat == P_GLOW) { gEmit = 2.2;
  } else if (pat == P_RUBBER) { c *= 0.7 + 0.7 * n1.r; c = mix(c, vec3(0.09, 0.062, 0.038), smoothstep(0.45, 0.75, n2.r) * 0.7);
  } else { c *= 0.9 + 0.2 * n1.r; if (bare > 0.5) { gSkin = 1.0; c = mix(c, c * vec3(1.1, 0.66, 0.58), clamp((n1.r - 0.35) * (0.5 + vFace.y), 0.0, 0.8)); gGrad.xy += (nz(met * 30.0).rb - 0.5) * 0.15 * near; } }
  // mud on the lower legs, rain, a dusting of snow on hats and shoulders
  float mud = smoothstep(0.42, 0.04, vRest.y) * vTile.x * smoothstep(0.35, 0.75, n1.r + n2.r * 0.25); if (vRest.y < 0.6 && pat != P_CAST) c = mix(c, vec3(0.06, 0.042, 0.027), mud);
  c *= 1.0 - 0.34 * uWeather.y * (1.0 - gSkin * 0.8); gRough = mix(gRough, gRough * 0.55, uWeather.y * 0.7);
  gScatter = c; diffuseColor = vec4(c, 1.0);
}
`;

const NORMAL = /* glsl */`
{ // tilt the normal by the relief slope, in a frame built from how the cloth coordinates run across the screen
  vec2 met = vCloth.z == 0.0 ? vec2(0.0) : vec2(vCloth.x * vCloth.z, vCloth.y); if (dot(gGrad, gGrad) > 0.0 && vCloth.z != 0.0) { vec3 p1 = dFdx(-vViewPosition), p2 = dFdy(-vViewPosition); vec2 u1 = dFdx(met), u2 = dFdy(met); vec3 a = cross(p2, normal), b = cross(normal, p1), tt = a * u1.x + b * u2.x, bb = a * u1.y + b * u2.y; float k = inversesqrt(max(max(dot(tt, tt), dot(bb, bb)), 1e-20)); normal = normalize(normal - (tt * gGrad.x + bb * gGrad.y) * k * faceDirection); }
  vec3 wn = inverseTransformDirection(normal, viewMatrix); float sn = uWeather.w * uWeather.x * smoothstep(0.35, 0.8, wn.y) * smoothstep(1.25, 1.4, vRest.y) * smoothstep(0.3, 0.6, nz(vRest.xz * 6.0).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8), sn * 0.9); gFluo *= 1.0 - sn; }
`;

const LIGHT = /* glsl */`
{ // things the standard model leaves out: light creeping round skin, fuzz on wool, the shine along hair, dyes that glow, tape that throws light back
  vec3 V = normalize(vViewPosition), N = normal; float nv = clamp(dot(N, V), 0.0, 1.0), ao = vShade.x; vec3 wn = inverseTransformDirection(N, viewMatrix); vec3 sky = uSkyAmb.rgb * uSkyAmb.w, gnd = uGndAmb.rgb * uGndAmb.w, amb = mix(gnd, sky, 0.5 + 0.5 * wn.y); vec3 sun = vec3(0.0); vec3 L = vec3(0.0, 1.0, 0.0);
  #if NUM_DIR_LIGHTS > 0
  sun = directLight.color; L = directLight.direction;
  #endif
  float nl = dot(N, L); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= ao;
  vec3 add = vec3(0.0); reflectedLight.indirectDiffuse *= 1.0 + gSkin * vec3(0.85, 0.5, 0.36); // skin passes daylight on, so a face in the shade is dim but never black
  if (gSkin > 0.0) { float w = max(0.0, (nl + 0.28) / 1.28) - max(nl, 0.0); add += gScatter * vec3(1.0, 0.38, 0.22) * sun * w * 0.45 * ao * 0.3183; }
  if (gFuzz > 0.0) { float r = pow(1.0 - nv, 3.0); add += (gScatter + 0.035) * r * gFuzz * (sun * max(0.0, nl * 0.5 + 0.5) + amb * 1.3) * 0.42 * ao; }
  if (gHair > 0.0) { vec3 T = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + N * 0.12), H = normalize(L + V); float th = dot(T, H), s = sqrt(max(0.0, 1.0 - th * th)); add += (gScatter * 1.6 + 0.02) * sun * pow(s, 34.0) * max(0.0, nl + 0.25) * 0.55 * ao; add += gScatter * sun * pow(1.0 - nv, 2.0) * max(0.0, dot(-V, L)) * 0.9; }
  if (gFluo > 0.0) { float e = dot(amb, vec3(0.05, 0.25, 0.7)) * 0.95 * ao + dot(sun, vec3(0.05, 0.25, 0.7)) * max(nl * 0.8 + 0.2, 0.0) * 0.32; add += gScatter * e * gFluo; }
  if (gRetro > 0.0) { float back = max(0.0, dot(V, L)); add += vec3(0.95, 0.97, 1.0) * sun * (pow(back, 14.0) * 0.8 + pow(back, 90.0) * 2.4) * (0.35 + 0.65 * nv) * smoothstep(0.02, 0.2, nl); }
  #ifdef USE_FOG
  if (gRetro > 0.0 && uLampP.w > 0.0) { // a camera flash or a headlamp comes straight back to whoever stands next to it
    vec3 to = normalize(cameraPosition - vFogWP); float e = lampOn(uLampP, uLampD, vFogWP) * pow(max(dot(to, normalize(uLampP.xyz - vFogWP)), 0.0), 200.0); if (uLampQ.w > 0.0) e += lampOn(uLampQ, uLampE, vFogWP) * pow(max(dot(to, normalize(uLampQ.xyz - vFogWP)), 0.0), 200.0);
    add += vec3(0.95, 0.97, 1.0) * min(e * 30.0, 4.0) * (0.3 + 0.7 * nv) * gRetro; }
  #endif
  { float sm = 1.0 - gRough; sm *= sm; float fr = mix(0.04, 1.0, pow(1.0 - nv, 5.0)); vec3 R = inverseTransformDirection(reflect(-V, N), viewMatrix); vec3 env = mix(gnd * 0.5, sky * 1.25, smoothstep(-0.25, 0.35, R.y)); vec3 F = mix(vec3(fr) * vSurf.z * 2.0, gScatter + fr * 0.5, gMetal); add += env * F * sm * ao * (gMetal > 0.0 ? 1.1 : 0.6 - 0.5 * gHair); }
  if (gEmit > 0.0) add += gScatter * gEmit * 1.4;
  reflectedLight.directDiffuse += add;
}
`;

/** {material, depth} shared by everybody. */
export function createMaterials(G) {
  const uniforms = { uReg: { value: regionTexture() }, uAtlas: { value: reliefTexture(G) }, uNoise: { value: noiseTexture(G) } };
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.FrontSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n' + HEAD_V + VERT)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec4 pBuild = person(${INFO.build}); objectNormal = normalize(objectNormal + (n0.xyz - normal.xyz) * pBuild.x + (n1.xyz - normal.xyz) * pBuild.y + (n2.xyz - normal.xyz) * pBuild.z);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${MORPH_V}
      if (int(aMat.x + 0.5) == ${id('strip')}) { float tip = mod(aMat.w, 16.0) / 15.0, ph = aMat.w * 1.7 + uClock.x * (2.2 + uWind.z * 5.0); transformed += tip * tip * vec3(sin(ph), 0.3 * sin(ph * 0.7), cos(ph * 1.13)) * (0.003 + 0.022 * uWind.z + 0.02 * uWind.w); }
      { int r = int(aMat.x + 0.5); vec4 a = region(r, 0), b = region(r, 1), c = region(r, 2), d = region(r, 3), st = person(${INFO.style}), bend = person(${INFO.bend}), ms = person(${INFO.misc}); int slot = int(a.w), fr = int(d.x + 0.5); vFace = person(${INFO.face}); vBase = vec4(a.rgb, 0.0); if (slot >= 0) { vec4 q = person(slot); vBase = q; } vSurf = b; vRect = c;
        vec2 u = unroll(fr, position); float sideL = position.x < 0.0 ? 1.0 : 0.0; if (aMat.z > 0.5) u.x += 360.0; float R = fr == 1 ? 0.2 : fr == 2 ? 0.063 : fr == 3 ? 0.08 : fr == 4 ? 0.088 : 0.0; vCloth = vec4(u, R * 0.0174533, fr == 1 ? 12.0 : fr == 2 ? 4.0 : fr == 3 ? 5.0 : 0.0); vTile = vec4(fr == 3 || (r >= ${id('boot')} && r <= ${id('sock')}) ? st.w : 0.0, d.yzw); vRest = position; vRestN = normal.xyz; vShade = vec2(aMat.y / 255.0, aMat.w / 255.0);
        float cr = 1.0; if (fr == 2) { float bd = mix(bend.y, bend.x, sideL); cr = mix(0.62, 1.3, smoothstep(0.15, 1.5, bd)); } else if (fr == 3) { float bd = mix(bend.w, bend.z, sideL); cr = mix(0.66, 1.25, smoothstep(0.15, 1.5, bd)); } else if (fr == 4) cr = pBuild.w; else if (fr == 1) cr = 0.95 - 0.35 * pBuild.y;
        float sty = slot == ${SLOTS.indexOf('jacket')} ? st.x : slot == ${SLOTS.indexOf('pants')} ? st.y : slot == ${SLOTS.indexOf('hat')} ? st.z : 0.0; vMisc = vec4(sty, ms.x + sideL * 0.37 + b.y * 0.13, cr, ms.y); vHairCol = slot == ${SLOTS.indexOf('jacket')} ? person(${SLOTS.indexOf('accent')}).rgb : slot == ${SLOTS.indexOf('skin')} ? person(${SLOTS.indexOf('beard')}).rgb : r == ${id('eye')} ? person(${SLOTS.indexOf('frames')}).rgb : vec3(0.0);
        if (slot == ${SLOTS.indexOf('skin')} || r == ${id('eye')}) vShade.x *= mix(1.0, ms.z, smoothstep(${f(CHIN + 0.06)}, ${f(CHIN + 0.135)}, position.y)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FRAG).replace('#include <color_fragment>', COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;').replace('#include <normal_fragment_maps>', NORMAL).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT);
  };
  material.customProgramCacheKey = () => 'hobh-human';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n' + HEAD_V).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MORPH_V); }; depth.customProgramCacheKey = () => 'hobh-human-depth';
  return { material, depth };
}
