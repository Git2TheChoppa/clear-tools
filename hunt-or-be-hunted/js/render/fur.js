// Shell fur for skinned or plain meshes: N thin copies of the surface pushed outwards, all in one instanced draw call.
// The geometry needs aExtra (y = fur length 0..1) and vertex colours, as produced by tools/sdf.mjs.
import * as THREE from 'three';

/** Same attributes, drawn `shells` times. Change .instanceCount for LOD. */
export function furGeometry(geometry, shells = 12) { const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index; for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); g.instanceCount = shells; g.boundingSphere = geometry.boundingSphere; return g; }

/**
 * Material for furGeometry(). length in metres at aExtra.y = 1, density in strands per metre, comb = model-space lay of the coat
 * (moose: back and down), droop 0..1, clump 0..1, root = how dark the roots are, sheen = grazing-angle highlight.
 * m.fur.{uShells,uFurLen,uFurDen,uComb,uFurFx,uFurTint} are live uniforms. uShells must match geometry.instanceCount.
 */
export function furMaterial(G, { length = 0.035, density = 260, comb = [0, -0.45, 0.9], droop = 0.75, clump = 0.5, root = 0.42, sheen = 0.25, shells = 12, tint = [1, 1, 1], roughness = 0.92, thickness = 0.62 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 }); const c = new THREE.Vector3(...comb).normalize();
  m.fur = { uShells: { value: shells }, uFurLen: { value: length }, uFurDen: { value: density }, uComb: { value: new THREE.Vector4(c.x, c.y, c.z, droop) }, uFurFx: { value: new THREE.Vector4(clump, root, sheen, thickness) }, uFurTint: { value: new THREE.Color(...tint) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.fur);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aExtra; uniform float uShells, uFurLen; uniform vec4 uComb; varying float vSh; varying vec3 vRP; varying vec3 vRN; varying vec2 vFE;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float sh = (float(gl_InstanceID) + 1.0) / uShells; vSh = sh; vRP = position; vRN = normal; vFE = aExtra.xy; float L = uFurLen * aExtra.y; vec3 cmb = uComb.xyz - normal * dot(uComb.xyz, normal); transformed += (normal * (sh - 0.35 * uComb.w * sh * sh) + cmb * sh * sh * uComb.w) * L; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vSh; varying vec3 vRP; varying vec3 vRN; varying vec2 vFE; uniform float uFurDen; uniform vec4 uFurFx; uniform vec3 uFurTint;
      vec3 furH(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { if (vFE.y < 0.02) discard; vec3 an = abs(vRN), q = vRP * uFurDen; vec2 uv = an.x > max(an.y, an.z) ? q.zy * vec2(0.62, 1.0) : an.y > an.z ? q.xz * vec2(1.0, 0.62) : q.xy * vec2(1.0, 0.75);
        vec2 big = floor(uv / 7.0); vec3 hb = furH(big + 17.0); vec2 cc = (big + 0.25 + 0.5 * hb.xy) * 7.0; uv = mix(uv, cc, -uFurFx.x * 0.32 * vSh * vSh * exp(-dot(uv - cc, uv - cc) * 0.09));
        vec2 cell = floor(uv), f = fract(uv) - 0.5; vec3 h = furH(cell); float tall = 0.42 + 0.58 * h.z; float rad = uFurFx.w * (1.0 - vSh / tall); float r = length(f - (h.xy - 0.5) * 0.45); float fw = max(fwidth(uv.x), fwidth(uv.y)); float cov = vSh < 0.09 ? 1.0 : smoothstep(rad + 0.12 + fw * 0.5, rad - 0.12 - fw * 0.5, r); cov = mix(cov, clamp(1.25 * (1.0 - vSh / 0.95), 0.0, 1.0), smoothstep(0.7, 2.2, fw)); if (cov < 0.42) discard;
        diffuseColor.rgb *= uFurTint * mix(uFurFx.y, 1.16, pow(vSh, 0.75)) * (0.8 + 0.42 * h.x) * mix(0.55, 1.0, vFE.x); }`)
      .replace('#include <opaque_fragment>', `{ float nv = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight += diffuseColor.rgb * uFurFx.z * nv * nv * nv * vSh * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 6.0; }
      #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'hobhfur1'; return m;
}
