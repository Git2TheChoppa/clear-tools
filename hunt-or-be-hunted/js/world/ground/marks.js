// Tracks, scrapes and craters. A ring of small patches lies on the ground and relights it as if something had pressed into it:
// deep and blue in snow, glossy in mud, faint on moss. Snow and mud pits are drawn outright, everything else only shades what is there.
import * as THREE from 'three';
import { noiseTexture } from '../../render/noisetex.js';
import { GLSL_GLOBALS, GLSL_SHARED } from '../../render/globals.js';
import { GLSL_HEIGHT, MAP_UV } from './maps.js';
import { GLSL_SUNMAP, lightLoop } from './sunmap.js';
import { GLSL_SKY } from './surface.js';
import { createPass } from './pass.js';

/** cell in the stamp sheet, half width and half length in metres, depth relative to the surface's give. */
const KIND = {
  moose: [0, 0.17, 0.17, 1], boot: [1, 0.19, 0.19, 0.7], wolf: [2, 0.10, 0.10, 0.6], bullet: [3, 0.16, 0.16, 1], drag: [4, 0.42, 0.95, 1.1], scuff: [5, 0.30, 0.36, 0.8], body: [6, 1.0, 1.15, 1.9], hole: [7, 0.24, 0.36, 2.0],
};
/** What each surface makes of a hoof: strength, depth in metres, 0 shade only / 1 snow / 2 wet mud, seconds until it is gone. */
const GIVE = { snow: [1, 0.10, 1, 420], mud: [1, 0.045, 2, 260], sand: [1, 0.030, 0, 220], forest: [0.9, 0.030, 0, 160], grass: [0.75, 0.028, 0, 140], road: [0.45, 0.010, 0, 120] };

// The stamp sheet: r height (0.5 = untouched), g how disturbed the surface is, b crumbs thrown around it. q.y points the way the maker was heading.
const SHEET = /* glsl */`
uniform sampler2D tNoise; varying vec2 vUv;
float line(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float oval(vec2 p, vec2 c, vec2 r){ return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
float pit(float d, float s){ return smoothstep(s, -s, d); }
float rim(float d, float w){ return exp(-d * d / (w * w)) * smoothstep(-w * 0.3, w * 0.3, d); }
float toe(vec2 p, float s){ p.x *= s; float t = clamp((p.y + 0.072) / 0.150, 0.0, 1.0); return max(abs(p.x - 0.034 + 0.013 * t * t) - 0.0285 * min(1.0, sqrt(t * 7.0)) * pow(1.0 - t * t * t, 0.6), abs(p.y - 0.003) - 0.075); }
void main(){
  vec2 g = vUv * vec2(4.0, 2.0), q = fract(g) * 2.0 - 1.0; int c = int(floor(g.x) + 4.0 * floor(g.y)); vec4 n = texture2D(tNoise, vUv * vec2(4.0, 2.0) * 0.23 + 0.17), m = texture2D(tNoise, vUv * vec2(4.0, 2.0) * 0.9); float h = 0.0, dirt = 0.0, bits = 0.0, wob = n.r - 0.5;
  if (c == 0) { vec2 p = q * 0.17 + wob * 0.004; float d = min(toe(p, 1.0), toe(p, -1.0)), w = min(oval(p, vec2(0.037, -0.108), vec2(0.011, 0.017)), oval(p, vec2(-0.037, -0.108), vec2(0.011, 0.017))), i = pit(d, 0.0045); h = min(-i * (0.72 + 0.28 * smoothstep(-0.07, 0.07, p.y)), -0.55 * pit(w, 0.005)); d = min(d, w); h += (0.20 + 0.25 * m.r) * rim(d, 0.016); dirt = pit(d - 0.008, 0.012); bits = smoothstep(0.62, 0.74, m.b) * pit(d - 0.035, 0.03); }
  else if (c == 1) { vec2 p = q * 0.19 + wob * 0.003; float d = min(min(oval(p, vec2(0.004, 0.058), vec2(0.052, 0.094)), oval(p, vec2(0.0, -0.104), vec2(0.039, 0.047))), line(p, vec2(0.004, 0.0), vec2(0.0, -0.09)) - 0.031), lug = smoothstep(0.15, 0.45, abs(fract(p.y / 0.021 + abs(p.x) * 16.0) - 0.5) * 2.0), arch = smoothstep(0.012, 0.004, abs(p.y + 0.052)); h = -pit(d, 0.004) * (0.95 - 0.42 * lug * step(d, -0.006) - 0.45 * arch); h += (0.16 + 0.2 * m.r) * rim(d, 0.014); dirt = pit(d - 0.006, 0.01); bits = smoothstep(0.64, 0.76, m.b) * pit(d - 0.03, 0.03); }
  else if (c == 2) { vec2 p = q * 0.10; vec2 a = vec2(abs(p.x), p.y); float d = oval(p, vec2(0.0, -0.024), vec2(0.029, 0.022)); d = max(d, 0.010 - length(p - vec2(0.0, -0.050))); d = min(d, min(oval(a, vec2(0.0145, 0.032), vec2(0.0105, 0.017)), oval(a, vec2(0.0360, 0.010), vec2(0.0105, 0.016)))); float claw = min(oval(a, vec2(0.0135, 0.058), vec2(0.0022, 0.005)), oval(a, vec2(0.0385, 0.035), vec2(0.0022, 0.005))); h = min(-pit(d, 0.0035), -0.6 * pit(claw, 0.002)) + 0.22 * rim(d, 0.009); dirt = pit(d - 0.004, 0.008); }
  else if (c == 3) { vec2 p = q * 0.16; float r = length(p), a = atan(p.y, p.x) / 6.2831853, ray = texture2D(tNoise, vec2(a * 3.0 + 0.1, 0.35)).r; h = -pit(r - 0.030, 0.018) + 0.75 * rim(r - 0.040, 0.020) * (0.5 + m.r); dirt = pit(r - 0.05 - 0.09 * smoothstep(0.45, 0.75, ray), 0.03); bits = smoothstep(0.55, 0.70, m.b + (ray - 0.5) * 0.4) * pit(r - 0.12, 0.03); }
  else if (c == 4) { vec2 p = q * vec2(0.42, 0.95); float e = smoothstep(0.95, 0.20, abs(p.y)), way = texture2D(tNoise, vec2(0.31, p.y * 0.22)).r - 0.5, w = 0.15 + 0.16 * (texture2D(tNoise, vec2(0.77, p.y * 0.30 + step(0.0, p.x) * 0.4)).r - 0.5), comb = texture2D(tNoise, vec2(p.x * 0.9 + way * 0.12, p.y * 0.10)).r, d = abs(p.x + way * 0.22) - w; h = -pit(d, 0.12) * e * (0.30 + 0.65 * comb) + rim(d - 0.02, 0.08) * e * (0.05 + 0.65 * m.r); dirt = pit(d + (m.r - 0.5) * 0.12, 0.07) * e; bits = smoothstep(0.60, 0.74, m.b) * pit(d - 0.10, 0.08) * e; }
  else if (c == 5) { vec2 p = q * vec2(0.30, 0.36) + wob * 0.03; float a = abs(p.x), e = smoothstep(0.24, 0.10, p.y) * smoothstep(-0.20, -0.02, p.y), d = abs(a - 0.052) - 0.032 * (0.6 + 0.4 * e); h = -pit(d, 0.014) * e * (0.6 + 0.5 * smoothstep(-0.15, 0.15, p.y)) + smoothstep(-0.05, -0.16, p.y) * smoothstep(-0.33, -0.2, p.y) * smoothstep(0.20, 0.05, a) * (0.2 + 0.9 * m.r); dirt = max(pit(d - 0.01, 0.02) * e, 0.75 * smoothstep(-0.02, -0.12, p.y) * smoothstep(-0.34, -0.2, p.y) * smoothstep(0.22, 0.08, a + (m.r - 0.5) * 0.2)); bits = smoothstep(0.52, 0.68, m.b) * smoothstep(0.36, 0.15, length(p + vec2(0.0, 0.10))); }
  else if (c == 6) { vec2 p = q * vec2(1.0, 1.15) + wob * 0.10 + (m.ra - 0.5) * 0.045; vec2 a = vec2(abs(p.x), p.y); float d = min(line(p, vec2(0.0, 0.50), vec2(0.0, -0.02)) - 0.19, length(p - vec2(0.0, 0.78)) - 0.115), arm = 9.0, leg = 9.0;
    for (int i = 0; i < 5; i++) { float k = float(i) * 0.25; arm = min(arm, line(a, vec2(0.16, 0.48), vec2(0.16, 0.48) + 0.60 * vec2(cos(mix(-0.55, 0.62, k)), sin(mix(-0.55, 0.62, k)))) - 0.062); leg = min(leg, line(a, vec2(0.08, 0.0), vec2(0.08, 0.0) + 0.86 * vec2(sin(mix(0.10, 0.44, k)), -cos(mix(0.10, 0.44, k)))) - 0.075); }
    h = min(-pit(d, 0.075), min(-0.50 * pit(arm, 0.055), -0.62 * pit(leg, 0.06))) * (0.72 + 0.50 * m.r); d = min(d, min(arm, leg)); h += rim(d, 0.085) * (0.05 + 0.62 * m.r); dirt = pit(d - 0.03, 0.05); bits = smoothstep(0.62, 0.75, m.b) * pit(d - 0.16, 0.08); }
  else { vec2 p = q * vec2(0.24, 0.36) + wob * 0.02; float d = oval(p, vec2(0.0, 0.03), vec2(0.082, 0.115)), t = abs(p.x) - 0.045 - 0.02 * m.r, in_ = pit(t, 0.02) * smoothstep(-0.34, -0.10, p.y) * step(p.y, 0.05), out_ = pit(t + 0.012, 0.02) * smoothstep(0.34, 0.16, p.y) * step(0.0, p.y); h = min(-pit(d, 0.022), -max(in_ * 0.42 * smoothstep(-0.36, 0.0, p.y), out_ * 0.34)); h += rim(d, 0.030) * (0.15 + 0.7 * m.r); dirt = max(pit(d - 0.03, 0.03), max(in_, out_)); bits = smoothstep(0.58, 0.72, m.b) * pit(d - 0.12, 0.06); }
  float edge = smoothstep(1.0, 0.90, max(abs(q.x), abs(q.y))); gl_FragColor = vec4(0.5 + 0.5 * clamp(h, -1.0, 1.0) * edge, clamp(dirt, 0.0, 1.0) * edge, bits * edge, 1.0);
}`;

const VERT = /* glsl */`
attribute vec4 iSpot, iLife, iForm; varying vec2 vQ; varying vec3 vTan, vBit, vUp; flat varying vec4 vMark; flat varying vec2 vHalf; uniform vec4 uClock;
${GLSL_HEIGHT}
vec3 markVertex(){
  float age = (uClock.x - iLife.z) / iLife.w, away = distance(cameraPosition.xz, iSpot.xy), show = iLife.y * (1.0 - smoothstep(0.65, 1.0, age)) * (1.0 - smoothstep(24.0, 42.0, away / max(1.0, iForm.w * 1.6))); vQ = position.xz; vMark = vec4(iLife.x, show, iForm.x, iForm.y); vHalf = iForm.zw;
  if (show <= 0.004 || age < 0.0) return vec3(0.0, -900.0, 0.0);
  float s = sin(iSpot.z), c = cos(iSpot.z); vec2 right = vec2(c, -s), ahead = vec2(-s, -c), xz = iSpot.xy + right * vQ.x * vHalf.x + ahead * vQ.y * vHalf.y; float y = groundCR(xz), e = 0.35;
  vUp = normalize(vec3(groundLin(xz - vec2(e, 0.0)) - groundLin(xz + vec2(e, 0.0)), 2.0 * e, groundLin(xz - vec2(0.0, e)) - groundLin(xz + vec2(0.0, e)))); vTan = normalize(vec3(right.x, 0.0, right.y) - vUp * dot(vUp.xz, right)); vBit = normalize(vec3(ahead.x, 0.0, ahead.y) - vUp * dot(vUp.xz, ahead));
  vec3 p = vec3(xz.x, y, xz.y), v = cameraPosition - p; return p + v * min(0.5, (0.022 + 0.0022 * away) / max(length(v), 0.05));      // a hair toward the eye, so it never sinks into the grid it lies on
}`;

const FRAG_HEAD = /* glsl */`
#ifndef USE_FOG
${GLSL_GLOBALS}
varying vec3 vFogWP;
#endif
varying vec2 vQ; varying vec3 vTan, vBit, vUp; flat varying vec4 vMark; flat varying vec2 vHalf; uniform sampler2D tSheet;
${GLSL_SHARED}${MAP_UV}${GLSL_SKY}${GLSL_SUNMAP}
uniform sampler2D tNoise; vec2 mdx, mdy;
vec4 stamp(vec2 q){ return textureGrad(tSheet, (vec2(mod(vMark.x, 4.0), floor(vMark.x * 0.25 + 0.01)) + clamp(q, -0.985, 0.985) * 0.5 + 0.5) * vec2(0.25, 0.5), mdx, mdy); }
float rise(vec2 q){ return stamp(q).r * 2.0 - 1.0; }`;

const FRAG_MAIN = /* glsl */`
vec3 mN, mUp = normalize(vUp), mEye = cameraPosition - vFogWP; float mH, mShade = 1.0, mFar = length(mEye); vec4 mS; mEye /= mFar; mdx = dFdx(vQ) * vec2(0.125, 0.25); mdy = dFdy(vQ) * vec2(0.125, 0.25);
{
  // loose snow slumps and wet mud sags, so their edges are read from a softer copy
  float soft = (vMark.z > 1.5 ? 0.009 : vMark.z > 0.5 ? 0.022 : 0.0) * 0.125 / vHalf.y; mdx *= max(1.0, soft / max(length(mdx), 1e-6)); mdy *= max(1.0, soft / max(length(mdy), 1e-6));
  vec3 T = normalize(vTan), B = normalize(vBit); vec2 per = vMark.w / vHalf, q = vQ; vec3 v = vec3(dot(mEye, T), dot(mEye, B), max(dot(mEye, mUp), 0.22));
  // look down into the pit instead of at a flat picture of it
  if (mFar < 16.0 && vMark.w > 0.02) { vec2 slide = v.xy / v.z * per; float s = 0.0, was = 0.0; for (int i = 0; i < 9; i++) { float d = -rise(vQ - slide * s); if (d <= s) { float b = max(was - (s - 0.125), 0.0), a = s - d; s -= 0.125 * a / max(a + b, 1e-4); break; } was = d; s += 0.125; } q = vQ - slide * max(s, 0.0); }
  mS = stamp(q); mH = mS.r * 2.0 - 1.0; float e = max(0.012, max(length(dFdx(vQ)), length(dFdy(vQ))) * 0.7); vec2 g = vec2(rise(q + vec2(e, 0.0)) - rise(q - vec2(e, 0.0)), rise(q + vec2(0.0, e)) - rise(q - vec2(0.0, e))) / (2.0 * e) * per; mN = normalize(mUp - (T * g.x + B * g.y) * 1.25);
  vec3 l = vec3(dot(uSunDir.xyz, T), dot(uSunDir.xyz, B), max(dot(uSunDir.xyz, mUp), 0.05)); for (int i = 1; i <= 4; i++) { float up = float(i) * 0.22; mShade = min(mShade, 1.0 - clamp((rise(q + l.xy / l.z * per * up) - mH - up) * 5.0, 0.0, 1.0)); }
}
`;
// Collects the light on the untouched ground and on the pressed one, shadows included.
const LIGHT_PARS = /* glsl */`
varying vec3 vViewPosition; struct LambertMaterial { vec3 diffuseColor; float specularStrength; }; vec3 litFlat = vec3(0.0), litMark = vec3(0.0), nFlat, nMark;
void RE_Direct_Mark(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in LambertMaterial m, inout ReflectedLight r) { litFlat += l.color * saturate(dot(nFlat, l.direction)); litMark += l.color * saturate(dot(nMark, l.direction)); }
void RE_Indirect_Mark(const in vec3 i, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in LambertMaterial m, inout ReflectedLight r) {}
#define RE_Direct RE_Direct_Mark
#define RE_IndirectDiffuse RE_Indirect_Mark
`;
const FRAG_OUT = /* glsl */`
{
  float low = clamp(-mH, 0.0, 1.0), ao = 1.0 - 0.62 * low * clamp(vMark.w * 14.0, 0.25, 1.0), show = vMark.y; vec3 flatL = ambientLit(mUp) * 1.25 + litFlat * RECIPROCAL_PI, markL = ambientLit(mN) * 1.25 * ao + litMark * RECIPROCAL_PI * mShade; vec4 air = valleyFog(vFogWP, cameraPosition);
  float shade = dot(markL, vec3(0.3, 0.55, 0.15)) / max(dot(flatL, vec3(0.3, 0.55, 0.15)), 1e-4), over = 0.0; vec3 own = vec3(0.0); shade = clamp(shade, 0.12, 2.2);
  if (vMark.z > 1.5) { over = smoothstep(0.10, 0.42, low); vec3 r = reflect(-mEye, normalize(mix(mN, mUp, smoothstep(0.6, 0.95, low)))); r.y = abs(r.y); float film = smoothstep(0.55, 0.9, low); own = vec3(0.032, 0.023, 0.015) * markL + skyInMirror(r) * mix(0.03, 0.03 + 0.97 * pow(1.0 - max(dot(mEye, mUp), 0.0), 5.0), film) * (0.35 + 0.65 * film); shade *= mix(1.0, 0.72, mS.g); }
  else if (vMark.z > 0.5) {      // same white as the snow layer of the ground, so the rim melts into it
    vec3 white = vec3(0.86, 0.88, 0.92) * mix(0.84, 1.14, texture2D(tNoise, vFogWP.xz * 0.0137).r), bounce = uSunCol.rgb * uSunCol.w * uSunDir.w * (0.012 + 0.022 * uSunDir.y); over = smoothstep(0.02, 0.22, abs(mH)); shade = 1.0;
    own = white * (mix(vec3(1.0), vec3(0.62, 0.80, 1.0), low) * markL + bounce + low * (ambientLit(mUp) * vec3(0.10, 0.17, 0.26) + litFlat * RECIPROCAL_PI * vec3(0.05, 0.09, 0.14))); }
  else shade *= mix(1.0, 0.52, mS.g * smoothstep(0.0, 0.35, low + 0.12)) * mix(1.0, 0.60, mS.b);      // damp soil from below, and crumbs of it
  over *= show; own = mix(lampLit(own, vFogWP), air.rgb, air.a); gl_FragColor = vec4(own * over, mix(1.0, mix(shade, 1.0, air.a), show * max(mS.g, smoothstep(0.02, 0.2, abs(mH)))) * (1.0 - over));
}`;

export function createMarks(G, shared, splash) {
  const MAX = G.quality.tier === 'low' ? 160 : 320, T = G.terrain, E = G.events, data = new Float32Array(MAX * 12), slots = new THREE.InstancedInterleavedBuffer(data, 12).setUsage(THREE.DynamicDrawUsage), geo = new THREE.InstancedBufferGeometry(); let next = 0;
  { const n = 4, w = n + 1, pos = [], idx = []; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) pos.push((i / n) * 2 - 1, 0, (j / n) * 2 - 1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); ['iSpot', 'iLife', 'iForm'].forEach((k, i) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(slots, 4, i * 4))); geo.instanceCount = 0; }
  const pass = createPass(G.renderer), fine = G.quality.tier === 'low' ? 1 : 2, sheet = new THREE.WebGLRenderTarget(512 * fine, 256 * fine, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(4, G.quality.aniso) }), tNoise = { value: noiseTexture(G) };
  let paint = null; const again = () => { paint = pass.material(SHEET, { tNoise }); }; again(); G.events.on('context:restored', again);
  // out = own colour + ground * alpha, and the picture's own alpha stays as it is
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tSheet: { value: sheet.texture }, tNoise, tHeight: shared.tHeight, tSun: shared.tSun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', 'vec3 spot = markVertex(), objectNormal = vUp;').replace('#include <begin_vertex>', 'vec3 transformed = spot;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_HEAD).replace('#include <lights_lambert_pars_fragment>', LIGHT_PARS).replace('#include <map_fragment>', FRAG_MAIN).replace('#include <normal_fragment_begin>', 'nFlat = normalize(mat3(viewMatrix) * mUp); nMark = normalize(mat3(viewMatrix) * mN); vec3 normal = nFlat, nonPerturbedNormal = nFlat;').replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_begin>', `vec2 reach = sunReach(vFogWP); float sunHere = reach.y;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n{ vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; vec2 e = min(c.xy, 1.0 - c.xy); sunHere = mix(reach.y, reach.x, smoothstep(0.0, 0.07, min(e.x, e.y)) * step(c.z, 1.0)); }\n#endif\n${lightLoop('sunHere')}`)
      .replace('#include <opaque_fragment>', FRAG_OUT).replace('#include <fog_fragment>', '');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = -20; mesh.visible = false; mesh.name = 'marks'; G.scene.add(mesh);

  /** Leave a mark. kind: moose (or hoof), boot, wolf, drag, scuff, body, bullet. Several parts of the game may report the same step; only the first counts. */
  function mark(x, z, yaw = 0, kind = 'moose', size = 1) {
    if (kind === 'hoof') kind = 'moose'; const snow = G.env.snowCover, give = GIVE[T.surfaceAt(x, z, snow)]; if (!KIND[kind] || !give) return; const [k, depth, stuff, life] = give; if (stuff === 1 && kind === 'moose') kind = 'hole'; const [cell, hw, hl, d] = KIND[kind], t = G.time;
    for (let i = 1; i <= 6; i++) { const o = ((next - i + MAX) % MAX) * 12; if (data[o + 4] === cell && data[o + 5] > 0 && Math.abs(t - data[o + 6]) < 0.2 && Math.abs(data[o] - x) + Math.abs(data[o + 1] - z) < 0.1) return; }
    const o = next * 12; data[o] = x; data[o + 1] = z; data[o + 2] = yaw; data[o + 3] = 0; data[o + 4] = cell; data[o + 5] = k; data[o + 6] = t; data[o + 7] = life * (kind === 'body' ? 2 : 1) * (1 - 0.6 * G.env.snowfall); data[o + 8] = stuff; data[o + 9] = depth * d * size * (stuff === 1 ? 0.45 + 0.55 * snow : 1); data[o + 10] = hw * size * (next & 1 ? -1 : 1); data[o + 11] = hl * size;      // every other one mirrored: left and right boots, and drags that do not repeat
    slots.addUpdateRange(o, 12); slots.needsUpdate = true; next = (next + 1) % MAX; geo.instanceCount = Math.max(geo.instanceCount, next || MAX); mesh.visible = true;
  }
  const clear = () => { for (let i = 0; i < MAX; i++) data[i * 12 + 5] = 0; slots.clearUpdateRanges(); slots.needsUpdate = true; geo.instanceCount = next = 0; mesh.visible = false; };

  // ---- who leaves them ----
  E.on('player:step', (e) => mark(e.x, e.z, e.yaw, 'moose')); E.on('season', clear);
  E.on('player:paw', () => { const p = G.player; mark(p.pos.x + p.fwd.x * 0.9, p.pos.z + p.fwd.z * 0.9, p.yaw, 'scuff'); }); E.on('player:land', () => { const p = G.player; mark(p.pos.x, p.pos.z, p.yaw, 'scuff'); });
  E.on('bullet:hit', ({ pos, what }) => { if (what !== 'ground') return; if (T.waterDepthAt(pos.x, pos.z) > 0.05) splash(pos.x, pos.z, 0.5); else mark(pos.x, pos.z, Math.random() * 6.28, 'bullet'); });
  const heading = (b) => (Math.hypot(b.vel.x, b.vel.z) > 0.3 ? Math.atan2(-b.vel.x, -b.vel.z) : 0), slid = new WeakMap();
  E.on('launch:land', (e) => { const rec = e.rec || e, b = rec.body; if (!b || rec.landing !== 'ground') return; mark(b.com.x, b.com.z, heading(b), 'body'); slid.set(rec, { x: b.com.x, z: b.com.z }); });
  E.on('body:contact', ({ rec, kind, speed }) => { const at = slid.get(rec); if (!at || kind !== 'ground' || speed < 2) return; const c = rec.body.com; if (Math.hypot(c.x - at.x, c.z - at.z) > 1.1) { mark(c.x, c.z, heading(rec.body), 'drag'); at.x = c.x; at.z = c.z; } });

  // Nobody else reports the feet of people and wolves, so they are followed here: a print each stride, left and right in turn.
  const walk = new WeakMap(), STRIDE = { hunter: ['boot', 0.74, 0.11], wolf: ['wolf', 0.52, 0.07] };
  function follow() {
    const eye = G.camera.position; for (const a of G.actors) {
      const s = STRIDE[a.kind]; if (!s || !a.alive || a.launchedAt || a.hidden || Math.abs(a.pos.x - eye.x) + Math.abs(a.pos.z - eye.z) > 60) continue; let w = walk.get(a); if (!w) walk.set(a, (w = { x: a.pos.x, z: a.pos.z, side: 1 }));
      const dx = a.pos.x - w.x, dz = a.pos.z - w.z, d = Math.hypot(dx, dz); if (d < s[1] * (a.speed > 2.6 ? 1.6 : 1)) continue; w.x = a.pos.x; w.z = a.pos.z; if (d > 3 || a.pos.y > T.heightAt(a.pos.x, a.pos.z) + 0.5) continue; w.side = -w.side; const n = (s[2] * w.side) / d; mark(a.pos.x - dz * n, a.pos.z + dx * n, Math.atan2(-dx, -dz), s[0]);
    }
  }
  /** The sheet of stamps is painted in the first frame of the game, before anybody has left a mark. */
  function update() { if (paint && G.booted) { pass.draw(paint, sheet); paint.dispose(); pass.dispose(); paint = null; } follow(); }
  return { mark, clear, mesh, update };
}
