// How the animals are shaded. Two materials per species (skin and fur shells) from one program each, shared by every animal of that species.
// Whatever differs between two animals of a species (tint, wet line, mud, snow, how many shells to draw) travels in "bone 0" of the skeleton,
// see FX below and rig.js, so sharing geometry, material and program costs nothing.
import * as THREE from 'three';
import { RNG } from '../../core/math.js';
import { noiseTexture } from '../../render/noisetex.js';
import { GLSL_GLOBALS } from '../../render/globals.js';

/** Slots of the 16 floats in bone 0. */
export const FX = { tintR: 0, tintG: 1, tintB: 2, white: 3, wetLine: 4, wet: 5, mud: 6, snow: 7, shells: 8, hair: 9, puff: 10, singe: 11, seed: 12, nose: 14 };

let hairTex = null;
/** Tileable map of hair lying along +V. R height of the strand on top, G a random number per strand, B height of the lock it belongs to, A slope across (0.5 = flat). One tile is 0.2 x 0.5 m. */
export function hairTexture(G) {
  if (hairTex) return hairTex; const N = 512, r = new RNG(77), H = new Float32Array(N * N), I = new Float32Array(N * N), L = new Float32Array(N * N);
  const stroke = (T, Id, x, y, w, len, h, bend, id) => {
    const y0 = Math.floor(y - len * 0.5), y1 = Math.ceil(y + len * 0.5); for (let j = y0; j <= y1; j++) { const t = (j - y0) / (y1 - y0), prof = Math.min(1, t * 5) * (1 - Math.pow(t, 5)) * (0.62 + 0.38 * t), W = w * (1 - 0.72 * t * t), cx = x + bend * (t - 0.5) * (t - 0.5) * 4; if (W < 0.4) continue; for (let i = Math.floor(cx - W); i <= Math.ceil(cx + W); i++) { const q = (i - cx) / W, v = h * prof * (1 - q * q); if (v <= 0) continue; const k = ((j % N) + N) % N * N + (((i % N) + N) % N); if (v > T[k]) { T[k] = v; if (Id) Id[k] = id; } } }
  };
  for (let i = 0; i < 420; i++) stroke(L, null, r.next() * N, r.next() * N, r.range(18, 36), r.range(90, 190), r.range(0.45, 1), r.range(-16, 16), 0);
  for (let i = 0; i < 6200; i++) stroke(H, I, r.next() * N, r.next() * N, r.range(3, 6.5), r.range(34, 78), r.range(0.35, 1), r.range(-7, 7), r.next());
  const d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = j * N + ((i + N - 2) % N), b = j * N + ((i + 2) % N), s = (H[b] - H[a]) * 0.35 + (L[b] - L[a]) * 1.6; d[k * 4] = H[k] * 255; d[k * 4 + 1] = I[k] * 255; d[k * 4 + 2] = L[k] * 255; d[k * 4 + 3] = Math.max(0, Math.min(255, 127.5 + s * 210)); }
  hairTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); hairTex.wrapS = hairTex.wrapT = THREE.RepeatWrapping; hairTex.magFilter = THREE.LinearFilter; hairTex.minFilter = THREE.LinearMipmapLinearFilter; hairTex.generateMipmaps = true; hairTex.anisotropy = Math.min(8, G.quality?.aniso || 4); hairTex.needsUpdate = true; return hairTex;
}

const VERT_HEAD = /* glsl */`
attribute vec4 aExtra; attribute vec3 aFlow; attribute vec2 aHair;
uniform vec4 uSeason, uWeather, uClock, uWind; uniform vec4 uCoat;
varying vec3 vRP; varying vec3 vRN; varying vec3 vFl; varying vec4 vEx; varying vec2 vHr; varying float vSh;
flat varying vec4 vF0; flat varying vec4 vF1; flat varying vec4 vF2; flat varying vec4 vF3;
`;
const VERT_NORMAL = /* glsl */`#include <defaultnormal_vertex>
  mat4 fx = getBoneMatrix(0.0); vF0 = fx[0]; vF1 = fx[1]; vF2 = fx[2]; vF3 = fx[3];
  vRP = position; vRN = normal; vEx = aExtra; vHr = aHair; vFl = normalMatrix * (skinMatrix * vec4(aFlow, 0.0)).xyz;
`;
const VERT_POS = /* glsl */`#include <begin_vertex>
  {
    float wetV = max(vF1.y, smoothstep(vF1.x + 0.06, vF1.x - 0.06, position.y));
    float L = uCoat.x * aExtra.y * vF2.y * (1.0 + 0.38 * uSeason.y - 0.28 * uSeason.w) * mix(1.0, 0.6, wetV);
    #ifdef FURRY
      float sh = (float(gl_InstanceID) + 1.0) / vF2.x; vSh = sh; if (float(gl_InstanceID) >= vF2.x) sh = 0.0;
      float sway = sin(uClock.x * 2.1 + position.x * 6.0 + position.z * 4.0 + position.y * 3.0) * uWind.z * 0.10;
      transformed += (normal * (sh * (1.0 - 0.62 * uCoat.y * (0.45 + 0.55 * sh))) + aFlow * (uCoat.y * sh * (0.35 + 0.65 * sh)) + cross(normal, aFlow) * (sway * sh * sh)) * L;
    #else
      vSh = 0.0; transformed += normal * (L * vF2.z);
    #endif
  }
`;

const FRAG_HEAD = /* glsl */`
#ifndef USE_FOG
${GLSL_GLOBALS}
#endif
uniform sampler2D uHair, uNoise; uniform vec4 uCoat, uLook, uIris, uSkin, uMuzzle;
varying vec3 vRP; varying vec3 vRN; varying vec3 vFl; varying vec4 vEx; varying vec2 vHr; varying float vSh;
flat varying vec4 vF0; flat varying vec4 vF1; flat varying vec4 vF2; flat varying vec4 vF3;
vec3 gT, gNs; float gHair, gGloss, gTip, gWet, gSlope, gId, gEye, gSnow, gLong, gRidge, gStray;
vec4 noiseAt(float s) { vec3 a = abs(vRN), q = vRP * s + vF3.x; return a.x > max(a.y, a.z) ? texture2D(uNoise, q.zy) : a.y > a.z ? texture2D(uNoise, q.xz) : texture2D(uNoise, q.xy); }
// light arriving from a world direction, for anything wet enough to reflect it
vec3 surroundings(vec3 d) { vec3 sky = uSkyAmb.rgb * uSkyAmb.w, gnd = uGndAmb.rgb * uGndAmb.w; float h = smoothstep(0.12, 0.42, d.y); vec3 c = mix(mix(gnd, sky, 0.18) * 0.45, sky * 1.15, h); return c * 0.31831; }
`;
/** Colour of the coat at this point: hair pattern, animal tint, dirt, water, snow. */
const FRAG_COLOR = /* glsl */`#include <color_fragment>
  gGloss = vEx.z; gEye = step(0.9, vEx.w); gHair = 1.0 - smoothstep(0.02, 0.16, vEx.w); gTip = 0.0; gSnow = 0.0; gId = 0.5; gSlope = 0.0; gLong = 0.0; gRidge = 1.0; gStray = 0.0;
  float cloth = vEx.w > 0.7 && vEx.w < 0.9 ? 1.0 : 0.0;
  vec4 big = noiseAt(1.7);
  gWet = max(vF1.y, smoothstep(vF1.x + 0.05, vF1.x - 0.09, vRP.y + (big.r - 0.5) * 0.12)); gWet = max(gWet, vF3.z * smoothstep(uMuzzle.w, uMuzzle.w * 0.7, distance(vRP, uMuzzle.xyz) + (big.g - 0.5) * 0.06)) * (1.0 - gEye);
  if (gHair > 0.5) {
    float shorn = smoothstep(0.34, 0.16, vEx.y); gLong = 1.0 - shorn; vec2 q = vHr * vec2(5.0, 2.0) * uLook.x; vec4 fine = mix(texture2D(uHair, q), texture2D(uHair, q * 2.7), shorn), lock = texture2D(uHair, q * 0.29 + 0.37); gId = fine.g;
    gRidge = smoothstep(0.40, 0.85, lock.b) * smoothstep(0.20, 0.65, fine.r); gStray = lock.a - 0.5;       // wet hair hangs together in clumps: only their ridges shine, and each points its own way
    float H = mix(fine.r, lock.b, 0.3) * (0.62 + 0.5 * lock.r) * mix(0.82, 1.12, fine.b); H = mix(H, H * (0.45 + 0.9 * lock.b), gWet); gSlope = ((fine.a - 0.5) * 1.1 + (lock.a - 0.5) * 1.7) * (1.0 - 0.85 * shorn);
    // where hair parts or meets its coordinates collapse; there, and on a muzzle too velvety to show single hairs, plain noise takes over
    vec2 hx = dFdx(vHr), hy = dFdy(vHr); float torn = 1.0 - smoothstep(0.08, 0.32, abs(hx.x * hy.y - hx.y * hy.x) / max(length(cross(dFdx(vRP), dFdy(vRP))), 1e-12));
    #ifdef FURRY
      float velvet = max(torn, 0.55 * smoothstep(0.105, 0.06, vEx.y)); if (velvet > 0.0) { H = mix(H, 0.2 + 0.7 * noiseAt(14.0).b, velvet); gId = mix(gId, 0.5, velvet); gSlope *= 1.0 - velvet; }
    #else
      float velvet = max(torn, 0.8 * shorn); H = mix(H, 0.5 + 0.35 * (noiseAt(11.0).b - 0.5), velvet); gId = mix(gId, 0.5, velvet); gSlope *= 1.0 - torn;
    #endif
    float root = mix(uLook.y, 0.72, shorn);
    #ifdef FURRY
      if (vEx.y < 0.012 || vSh > 1.001) discard;
      float cov = (H * 1.06 - vSh * 0.92 + 0.02) / max(fwidth(H) * 1.3, 0.035) + 0.5; if (cov < COV_CUT) discard; diffuseColor.a = clamp(cov, 0.0, 1.0);
      float up = vSh; gTip = up;
      diffuseColor.rgb *= mix(root, 1.18, pow(up, 0.72)) * (0.80 + 0.40 * gId);
    #else
      float up = clamp(H * 1.1, 0.0, 1.0); gTip = up * 0.6; float far = clamp(length(fwidth(vHr)) * 34.0, 0.0, 1.0);
      diffuseColor.rgb *= mix(mix(root + 0.06, 1.22, up) * (0.86 + 0.28 * gId), 0.86, far * 0.5);
      gSlope *= 1.0 - 0.4 * far;
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + 0.012, smoothstep(0.72, 0.9, gId) * smoothstep(0.35, 0.95, up) * uLook.w * (1.0 - shorn));   // pale-tipped guard hairs
    diffuseColor.rgb *= 0.82 + 0.36 * big.r;
    float pore = smoothstep(0.10, 0.045, vEx.y) * smoothstep(uMuzzle.w * 0.95, uMuzzle.w * 0.55, distance(vRP, uMuzzle.xyz)); if (pore > 0.0) diffuseColor.rgb *= 1.0 - 0.5 * pore * smoothstep(0.05, 0.0, noiseAt(3.0 / uMuzzle.w).g);       // roots of the whiskers
  } else if (cloth > 0.5) { vec4 w = noiseAt(9.0); diffuseColor.rgb *= 0.86 + 0.28 * w.b; gSlope = (w.r - 0.5) * 0.5; }
  if (gEye < 0.5) {
    vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.3, 0.6, 0.1));
    c *= vF0.rgb; float bare = vEx.w > 0.3 && vEx.w < 0.7 ? 1.0 : 0.0;
    c = mix(c, mix(vec3(0.66, 0.6, 0.51) * clamp(0.42 + 5.2 * lum, 0.0, 1.12), uSkin.rgb * (0.4 + 0.6 * vEx.x), bare), vF0.w * (vEx.w > 0.1 && vEx.w < 0.3 ? 0.35 : 1.0));
    float g = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, vec3(g) * vec3(1.04, 1.0, 0.95) * 1.3, uSeason.y * 0.38 * gHair * (1.0 - vF0.w));       // winter coat: longer, greyer
    float ch = smoothstep(0.42, 0.56, big.r + (big.a - 0.5) * 0.5) * vF3.w; ch = max(ch, vF2.w * smoothstep(0.42, 0.62, noiseAt(0.9).r)); c = mix(c, vec3(0.007, 0.006, 0.006) + c * 0.08, ch * 0.9);
    if (vF1.z > 0.0) {       // straight from the wallow: thick and still wet below, thrown up the flanks in smears, dry and pale where it is thin
      float load = vF1.z * 1.55 - vRP.y * 0.66 + (noiseAt(0.62).r - 0.5) * 1.1 + (noiseAt(3.1).r - 0.5) * 0.55 + (texture2D(uNoise, vHr * vec2(5.0, 1.0)).r - 0.5) * 0.9, thick = smoothstep(0.45, 1.05, load), mud = smoothstep(0.05, 0.62, load + (gTip - 0.4) * 0.8);
      c = mix(c, mix(vec3(0.120, 0.095, 0.069), vec3(0.052, 0.039, 0.028), thick) * (0.55 + 0.75 * gTip + 0.35 * noiseAt(7.0).r), mud * 0.94); gHair *= 1.0 - 0.45 * mud * thick;
    }
    c *= mix(1.0, 0.46, gWet * (1.0 - 0.6 * vF0.w)); gGloss = max(gGloss, gWet * 0.42);
    float lies = vF1.w * smoothstep(0.25, 0.85, vRN.y + (big.b - 0.5) * 0.4) * smoothstep(uMuzzle.w * 0.7, uMuzzle.w * 1.5, distance(vRP, uMuzzle.xyz)), grain = 0.18 + 0.34 * noiseAt(5.5).r + 0.22 * big.r + 0.26 * noiseAt(23.0).b;
    float sn = 0.94 * smoothstep(grain - 0.06, grain + 0.42, lies * 1.15) * step(0.01, lies) * (1.0 - gWet);       // settles where it can lie, not on a warm nose
    #ifdef FURRY
      sn *= smoothstep(0.05, 0.6, vSh + 0.25 * vF1.w);
    #endif
    gSnow = sn; c = mix(c, vec3(0.80, 0.83, 0.88), sn); gGloss *= 1.0 - sn;
    diffuseColor.rgb = c;
  } else {
    vec2 e = vColor.rg * 2.0 - 1.0; float r = length(e), back = step(vColor.b, 0.5); float a = atan(e.y, e.x);
    float streak = 0.75 + 0.5 * texture2D(uNoise, vec2(a * 0.9, r * 0.7)).a; vec3 iris = uIris.rgb * streak * mix(0.55, 1.25, smoothstep(0.25, 0.62, r)); iris *= 1.0 - smoothstep(0.60, 0.70, r) * 0.85;
    float pr = length(e / mix(vec2(0.40, 0.19), vec2(0.23), uIris.w)); iris = mix(vec3(0.0022, 0.002, 0.003), iris, smoothstep(0.9, 1.08, pr));
    vec3 white = mix(vec3(0.52, 0.42, 0.37), vec3(0.30, 0.13, 0.10), smoothstep(0.35, 0.75, texture2D(uNoise, e * 0.8).a) * 0.6); diffuseColor.rgb = mix(iris, white, max(back, smoothstep(0.70, 0.76, r)));
  }
`;
const FRAG_NORMAL = /* glsl */`#include <normal_fragment_maps>
  gNs = normal; vec3 fl = normalize(vFl - normal * dot(vFl, normal) + vec3(1e-5)), sd = cross(normal, fl); gT = fl;
  if (gHair > 0.05 || cloth > 0.5) { normal = normalize(normal - sd * gSlope * uLook.z * (1.0 - gSnow) + fl * 0.12 * gHair * gLong); gT = normalize(fl + gNs * (0.22 + (gId - 0.5) * 0.34) * mix(0.4, 1.0, gLong) + sd * (gStray * gWet * 1.7)); }
  else if (gEye < 0.5) { vec4 n0 = noiseAt(26.0); vec3 g = vec3(n0.g - 0.5, n0.b - 0.5, n0.r - 0.5); normal = normalize(normal + (sd * g.x + fl * g.y) * 0.35 * vEx.z); }
`;
const FRAG_LIGHT = /* glsl */`#include <lights_physical_pars_fragment>
void RE_Direct_Coat(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  ReflectedLight bare = reflectedLight; if (gHair < 0.98) {
    RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, bare); if (gEye < 0.5) bare.directSpecular = mix(reflectedLight.directSpecular, bare.directSpecular, 0.5);       // pores break up the shine of skin
    if (gHair < 0.02) { reflectedLight = bare; return; }
  }
  vec3 l = directLight.direction; float nl = dot(geometryNormal, l), wrap = 0.30; float d = clamp((nl + wrap) / ((1.0 + wrap) * (1.0 + wrap)), 0.0, 1.0);
  reflectedLight.directDiffuse += directLight.color * d * BRDF_Lambert(material.diffuseColor);
  // hair highlight: one pale lobe off the surface, one wide lobe tinted by the hair
  vec3 h = normalize(l + geometryViewDir); float th = dot(gT, h), s = sqrt(max(0.0, 1.0 - th * th)), lit = smoothstep(-0.05, 0.5, dot(gNs, l)); float tight = mix(26.0, 90.0, gWet);
  float amt = uCoat.w * mix(0.55, 1.0, gTip) * (1.0 - gSnow); reflectedLight.directSpecular += directLight.color * lit * amt * (vec3(mix(0.0075, 0.023 * gRidge, gWet)) * pow(s, tight) + material.diffuseColor * 0.10 * pow(s, 9.0));
  // sun behind the animal: light runs through the tips along the outline
  float rim = 1.0 - clamp(abs(dot(gNs, geometryViewDir)), 0.0, 1.0), b = clamp(dot(geometryViewDir, -l), 0.0, 1.0); reflectedLight.directDiffuse += directLight.color * (rim * rim * (0.06 + rim * b * b * b * 1.5) * (0.25 + 0.75 * gTip) * smoothstep(-0.8, 0.0, dot(gNs, l)) * uCoat.w) * (material.diffuseColor * 1.5 + 0.02);
  if (gHair < 0.98) { reflectedLight.directDiffuse = mix(bare.directDiffuse, reflectedLight.directDiffuse, gHair); reflectedLight.directSpecular = mix(bare.directSpecular, reflectedLight.directSpecular, gHair); }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Coat
`;
const FRAG_END = /* glsl */`#include <lights_fragment_end>
  {
    float ao = vEx.x, nv = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), ed = 1.0 - clamp(dot(gNs, geometryViewDir), 0.0, 1.0); reflectedLight.indirectDiffuse *= mix(ao, 1.0, 0.12) * (1.0 + 0.35 * gHair); reflectedLight.directDiffuse *= mix(0.55, 1.0, ao); reflectedLight.directSpecular *= ao;
    vec3 R = reflect(-geometryViewDir, geometryNormal), wr = (vec4(R, 0.0) * viewMatrix).xyz, wn = (vec4(gNs, 0.0) * viewMatrix).xyz;
    if (gHair > 0.02) { float s = pow(ed, 2.6) * 0.16 + mix(0.004, 0.012 + 0.03 * gRidge, gWet); reflectedLight.indirectSpecular += surroundings(normalize(wn * 0.75 + wr * 0.5)) * s * uCoat.w * ao * (1.0 - gSnow) * (0.45 + 0.55 * gTip) * gHair; }
    if (gHair < 0.98) { float f = 0.04 + 0.96 * pow(1.0 - nv, 5.0); vec3 env = surroundings(wr); if (gEye > 0.5) env = mix(env, uSkyAmb.rgb * uSkyAmb.w * 0.62, smoothstep(0.30, 0.42, wr.y) * smoothstep(0.92, 0.80, wr.y)); reflectedLight.indirectSpecular += env * f * gGloss * mix(0.5, 1.0, ao) * (gEye > 0.5 ? 1.5 : vEx.w > 0.5 && vEx.w < 0.7 ? 0.25 : 1.0) * (1.0 - gHair); }       // little sky gets into a mouth
  }
`;

/** spec: {hair m, lie 0..1, sheen, scale of the pattern, root darkness, relief, grizzle, iris [r,g,b], round pupil 0..1, skin [r,g,b]} -> {skin, fur} */
export function coatMaterials(G, spec, meta) {
  const uniforms = { uHair: { value: hairTexture(G) }, uNoise: { value: noiseTexture(G) }, uCoat: { value: new THREE.Vector4(spec.hair, spec.lie, 0, spec.sheen) }, uLook: { value: new THREE.Vector4(spec.scale, spec.root, spec.relief, spec.grizzle) }, uIris: { value: new THREE.Vector4(...spec.iris, spec.round) }, uSkin: { value: new THREE.Vector4(...(spec.skin || [0.32, 0.17, 0.145]), 0) }, uMuzzle: { value: new THREE.Vector4(...meta.mouth, meta.top * 0.17) } };
  const make = (furry) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }); if (furry) m.defines = { ...m.defines, FURRY: 1 };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms); const soft = furry && m.alphaToCoverage;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <defaultnormal_vertex>', VERT_NORMAL).replace('#include <begin_vertex>', VERT_POS);
      s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_HEAD).replace('#include <color_fragment>', FRAG_COLOR.replace('COV_CUT', soft ? '0.04' : '0.5')).replace('#include <normal_fragment_maps>', FRAG_NORMAL)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = gEye > 0.5 ? 0.17 : mix(0.9, 0.24, gGloss);').replace('#include <lights_physical_pars_fragment>', FRAG_LIGHT).replace('#include <lights_fragment_end>', FRAG_END);
    };
    m.customProgramCacheKey = () => 'creature' + (furry ? (m.alphaToCoverage ? 'Fa' : 'Fd') : 'S'); return m;
  };
  return { skin: make(false), fur: make(true), uniforms };
}
