// Surfaces of the first-person rig: the short coat of the snout, the bare wet leather of the nose, and what the weather leaves
// on snout and antlers (soaked fur, beads of water, settled snow, mud that dries and flakes off).
import * as THREE from 'three';
import { noiseTexture } from '../../render/noisetex.js';
import { furMaterial } from '../../render/fur.js';
import { antlerMaterial } from '../antlers.js';
import { RIG_GLSL } from './light.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
/** Live values shared by every material of the rig. The rig is drawn in camera space, so its shaders need uEnvRot to find the real sky. */
export const rigUniforms = (G) => ({
  uEnvRot: { value: new THREE.Matrix3() },    // camera space -> world space
  uCoat: v4(),      // wet, snow, mud, dryness of the mud, all 0..1
  uGlow: v4(0, 0, 0, 1), // rgb light shed by string lights and screens, w bounce light
  uBlow: v4(),      // xyz how far the wind bends the fur, w time
  uDisco: v4(),     // xyz where the mirror ball hangs, w strength
  uBulb: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) },      // see light.js
  uBulbCol: { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uNoise: { value: noiseTexture(G) },
});

const COVER = /* glsl */`
  // Snow (x) and mud (y) lying on a rest-pose position with a given upward tilt in the world. low: 0..1, how close it is to where mud comes from.
  vec2 rigCover(vec3 p, float up, float low) {
    if (uCoat.y + uCoat.z < 0.001) return vec2(0.0); vec4 a = texture2D(uNoise, p.xz * 2.7 + p.y * 1.7), b = texture2D(uNoise, p.xz * 9.0 - p.y * 5.0 + 0.4), c = texture2D(uNoise, p.xz * 1.5 + p.y * 1.9 + 0.17);
    float snow = smoothstep(0.0, 0.3, uCoat.y * 1.3 - (1.0 - clamp(up, 0.0, 1.0)) * 0.8 - (a.r * 0.7 + b.r * 0.45) * 0.85 + 0.1);
    float smear = smoothstep(0.0, 0.09, c.r * 0.72 + b.r * 0.3 + low * 0.22 - mix(1.08, 0.36, uCoat.z)), drops = smoothstep(0.34, 0.24, texture2D(uNoise, p.xz * 3.3 + p.y * 4.1).g) * smoothstep(0.02, 0.1, a.r + low * 0.2 - mix(1.0, 0.42, uCoat.z)); return vec2(snow, max(smear, drops) * (1.0 - snow));
  }
  vec3 rigMud(vec3 p) { vec4 n = texture2D(uNoise, p.xz * 11.0 + p.y * 7.0); return mix(vec3(0.034, 0.024, 0.015), vec3(0.17, 0.13, 0.09), uCoat.w * (0.75 + 0.5 * n.r)) * mix(0.65, 1.3, n.b) * mix(0.8, 1.2, n.r); }
  vec3 rigSnow(vec3 p) { return vec3(0.8, 0.84, 0.9) * mix(0.72, 1.08, texture2D(uNoise, p.xz * 6.0 + p.y * 5.0).r * 0.6 + texture2D(uNoise, p.xz * 17.0 - p.y * 11.0).b * 0.4); }
`;
const LOCKS = /* glsl */`
  // Hairs lie together in long thin locks, some light, some dark: 0..1. Seen from above, or from the side on the cheeks.
  float rigStreak(float across, float along) { return texture2D(uNoise, vec2(across * 9.5, along * 0.31)).b + texture2D(uNoise, vec2(across * 4.3 + 0.4, along * 0.17)).b; }
  float rigLock(vec3 p, vec3 n) { return smoothstep(0.4, 1.6, mix(rigStreak(p.x, p.z), rigStreak(p.y + p.z * 0.27, p.z), smoothstep(0.45, 0.8, abs(n.x)))); }
  // Colour, sunlight and sky glinting on a lock. Only the tips shine; a whole coat under a low sun would otherwise turn as pale as suede.
  float rigShade(float lock) { return mix(mix(0.52, 0.3, uCoat.x), 1.35, lock); }
  float rigGloss(float lock) { return (0.1 + 0.6 * lock * lock) * (1.0 + uCoat.x); }
  float rigGlint(float lock) { return mix(1.0, 5.0 * lock * lock, uCoat.x); }
`;
const LIT = `#include <lights_fragment_begin>\n irradiance += rigLight(-vViewPosition, normal);`;
// Fur has no hard edge between sun and shade: the hairs stand clear of the skin and pass light on. And with the sun behind you, your own skull is in its way.
const skull = '1.0 - smoothstep(1.35, 0.75, length((sunDir.xy / max(sunDir.z, 0.02) * (0.02 + vViewPosition.z) - vViewPosition.xy) / vec2(0.17, 0.22))) * smoothstep(0.0, 0.15, sunDir.z)';
const scatter = (fur, sunlit = skull) => /* glsl */`#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  { vec3 sunDir = directionalLights[0].direction; float open = ${sunlit}, nl = dot(normal, sunDir), wrap = 0.55 * (${fur}), soft = max(0.0, (nl + wrap) / (1.0 + wrap));
    reflectedLight.directDiffuse += directionalLights[0].color * BRDF_Lambert(material.diffuseColor) * (mix(soft, soft * soft, ${fur}) * open - max(nl, 0.0)); reflectedLight.directSpecular *= open; }
  #endif`;
const MIRROR = `#include <lights_fragment_maps>\n radiance += rigEnv(uEnvRot * reflect(-geometryViewDir, normal), material.roughness);`;

/** Skin under the coat, painted with hairs so it holds up alone when there is no shell fur, and the nose leather. */
export function snoutMaterial(G, U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aExtra; varying vec4 vX; varying vec3 vRP, vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vX = aExtra; vRP = position; vRN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', /* glsl */`#include <fog_pars_fragment>
      varying vec4 vX; varying vec3 vRP, vRN; uniform sampler2D uNoise; ${RIG_GLSL} ${COVER} ${LOCKS}
      // Rest-pose texture lookups: from above or from the front for the nose, along the lay of the hair for the coat.
      vec4 noseTex(vec3 p, float k) { return mix(texture2D(uNoise, p.xz * k), texture2D(uNoise, p.xy * k + 0.3), smoothstep(0.35, 0.75, abs(vRN.z))); }
      vec4 hairTex(vec3 p, float across, float along) { return mix(texture2D(uNoise, vec2(p.x * across, p.z * along)), texture2D(uNoise, vec2(p.y * across + p.z * across * 0.3, p.z * along) + 0.5), smoothstep(0.45, 0.8, abs(vRN.x))); }
      float hairAt(vec3 p) { return hairTex(p, 4.2, 0.55).b * 0.6 + hairTex(p, 10.0, 1.2).b * 0.4; }
      float creaseAt(vec3 p) { return smoothstep(0.62, 1.0, noseTex(p, 13.0).g); }
      float reliefAt(vec3 p, float bare) { return bare > 0.5 ? creaseAt(p) * -0.0011 + noseTex(p, 5.0).r * 0.002 : (hairAt(p) - 0.5) * 0.0035; }
      vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      // Beads of water: xy = tilt of their surface, z = coverage.
      vec3 beads(vec2 p, float amount) { vec2 c = floor(p); vec3 h = h3(c); float r = (0.1 + 0.3 * h.z) * step(h.y, amount); vec2 d = fract(p) - 0.5 - (h3(c + 9.0).xy - 0.5) * (1.0 - 2.0 * r) * 0.85; float l = length(d), m = r > 0.0 ? smoothstep(r, r * 0.72, l) : 0.0; return vec3(d / max(r, 0.01) * m, m); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float bare = smoothstep(0.3, 0.7, vX.z), up = (uEnvRot * normalize(vNormal)).y; vec4 blot = noseTex(vRP, 4.0); float hair = hairAt(vRP), crease = creaseAt(vRP), lock = rigLock(vRP, vRN); vec3 bead = vec3(0.0); if (bare > 0.01) { vec2 q = mix(vRP.xz, vRP.xy, step(0.55, abs(vRN.z))); bead = beads(q * 95.0, 0.1 + 0.5 * uCoat.x); vec3 big = beads(q * 42.0 + 5.0, 0.05 + 0.45 * uCoat.x); bead = mix(bead, big, step(bead.z, big.z)) * bare * (1.0 - vX.w); }
        vec3 fur = diffuseColor.rgb * mix(0.3, 1.2, hair) * rigShade(lock) * mix(0.8, 1.2, blot.r) * mix(1.0, 0.45, uCoat.x), hide = diffuseColor.rgb * mix(1.35, 0.35, crease) * mix(0.7, 1.35, blot.r);
        diffuseColor.rgb = mix(fur, hide, bare); vec2 cover = rigCover(vRP, up, smoothstep(-0.3, -0.48, vRP.y)); cover *= 1.0 - vX.w; cover.x *= mix(1.0, 0.25, bare); diffuseColor.rgb = mix(mix(diffuseColor.rgb, rigMud(vRP), cover.y), rigSnow(vRP), cover.x);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.92, 0.5, uCoat.x), mix(0.3, 0.17, uCoat.x) + 0.3 * crease + 0.25 * blot.r, bare); roughnessFactor = mix(roughnessFactor, mix(0.35, 0.95, uCoat.w), cover.y); roughnessFactor = mix(mix(roughnessFactor, 0.85, cover.x), 0.05, bead.z);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { vec3 vp = -vViewPosition, dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), h = reliefAt(vRP, bare), k = (1.0 - cover.x) * (1.0 - smoothstep(0.0012, 0.004, length(dFdx(vRP)) + length(dFdy(vRP))) * 0.8); normal = normalize(abs(det) * normal - sign(det) * k * ((reliefAt(vRP + dFdx(vRP), bare) - h) * r1 + (reliefAt(vRP + dFdy(vRP), bare) - h) * r2));
          normal = normalize(normal + (vec3(bead.x, 0.0, 0.0) + mix(vec3(0.0, 0.0, bead.y), vec3(0.0, bead.y, 0.0), step(0.55, abs(vRN.z)))) * 1.3); }`)
      .replace('#include <lights_fragment_begin>', LIT).replace('#include <lights_fragment_maps>', MIRROR).replace('#include <lights_fragment_end>', scatter('1.0 - bare'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float ao = vX.x * (1.0 - vX.w * 0.9); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(0.35, 1.0, ao); reflectedLight.directSpecular *= ao * mix(rigGloss(lock), 1.0, bare); reflectedLight.indirectSpecular *= ao * ao * mix(rigGlint(lock), 1.0, bare); }')
      .replace('#include <opaque_fragment>', `{ float nv = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * (1.0 - bare) * nv * nv * 0.5 + rigEnv(uEnvRot * vec3(0.0, 0.3, -1.0), 0.6) * bead.z * 0.06 * smoothstep(0.3, -0.8, bead.y); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rig-snout8'; return m;
}

/** The shell coat. Lies back from the nose towards the eyes; ruffles in the wind, mats down when wet. */
export function coatMaterial(G, U, shells) {
  const m = furMaterial(G, { length: 0.016, density: 1000, comb: [0, 0.3, 1], droop: 0.95, clump: 0.35, root: 0.45, sheen: 0.12, thickness: 0.72, roughness: 0.86, shells }), inner = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    inner(s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('attribute vec4 aExtra;', 'attribute vec4 aExtra; uniform vec4 uBlow, uCoat;').replace('uFurLen * aExtra.y; vec3', 'uFurLen * aExtra.y * (1.0 - 0.3 * uCoat.x); vec3')
      .replace('#include <skinning_vertex>', `{ float sh = (float(gl_InstanceID) + 1.0) / uShells; transformed += uBlow.xyz * (sh * sh * uFurLen * aExtra.y * (0.6 + 0.4 * sin(uBlow.w * 23.0 + position.z * 31.0) + 0.35 * sin(uBlow.w * 37.0 + position.x * 60.0 + position.z * 12.0))); }\n#include <skinning_vertex>`);
    // Strands thinner than a pixel must not sparkle; there, broad locks of hair carry the texture instead.
    s.fragmentShader = s.fragmentShader.replace('uFurFx.x * 0.32', '(uFurFx.x + 1.3 * uCoat.x) * 0.32').replace('(0.8 + 0.42 * h.x)', 'mix(0.8 + 0.42 * h.x, 1.0, smoothstep(0.5, 1.6, fw))').replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n uniform sampler2D uNoise; ${RIG_GLSL} ${COVER} ${LOCKS}`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        vec2 cover = rigCover(vRP, (uEnvRot * normalize(vNormal)).y, smoothstep(-0.3, -0.48, vRP.y)); float lock = rigLock(vRP, vRN);
        diffuseColor.rgb *= mix(1.0, 0.42, uCoat.x) * mix(0.82, 1.2, texture2D(uNoise, vRP.xz * 5.0 + vRP.y * 3.0).r) * rigShade(lock); diffuseColor.rgb = mix(mix(diffuseColor.rgb, rigMud(vRP), cover.y), rigSnow(vRP), cover.x * mix(smoothstep(0.15, 0.6, vSh), 1.0, cover.x));
        roughnessFactor = mix(mix(roughnessFactor, 0.36, uCoat.x), mix(0.4, 0.95, uCoat.w), cover.y);`)
      .replace('#include <lights_fragment_begin>', LIT).replace('#include <lights_fragment_maps>', MIRROR).replace('#include <lights_fragment_end>', scatter('1.0')).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.directSpecular *= rigGloss(lock); reflectedLight.indirectSpecular *= vFE.x * smoothstep(0.2, 1.0, vSh) * rigGlint(lock);');
  };
  m.customProgramCacheKey = () => 'rig-coat9'; return m;
}

/** The world's antler material, plus rig light, rig weather and reflections on the polished tips. */
export function rackMaterial(G, U) {
  const base = antlerMaterial(G), m = base.clone(), inner = base.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    inner(s, r); Object.assign(s.uniforms, U);
        s.fragmentShader = s.fragmentShader.replaceAll('uWeather.y', 'uCoat.x').replace('uniform sampler2D uNoise;', `uniform sampler2D uNoise;
#define RIG_BULBS
${RIG_GLSL} ${COVER}`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
        vec2 cover = rigCover(vAP + 3.0, (uEnvRot * normalize(vNormal)).y, 0.0); diffuseColor.rgb = mix(mix(diffuseColor.rgb, rigMud(vAP), cover.y), rigSnow(vAP), cover.x); roughnessFactor = mix(mix(roughnessFactor, mix(0.35, 0.95, uCoat.w), cover.y), 0.85, cover.x);`)
      .replace('#include <lights_fragment_begin>', LIT).replace('#include <lights_fragment_maps>', MIRROR).replace('#include <lights_fragment_end>', scatter('fuzz', '1.0')).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectSpecular *= vAnt.w * (1.0 - fuzz);')
      // velvet held against the sun has a glowing edge
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        { vec3 eye = normalize(vViewPosition); float nv = 1.0 - abs(dot(normal, eye)); outgoingLight += directionalLights[0].color * diffuseColor.rgb * fuzz * pow(max(0.0, -dot(eye, directionalLights[0].direction)), 3.0) * nv * nv * nv * 1.5; }
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rig-rack6'; return m;
}
