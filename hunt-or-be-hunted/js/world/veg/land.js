// The lie of the land for shaders that place plants themselves: ground height and the biome map. Shares the ground module's textures when it can.
import * as THREE from 'three';
import { WORLD } from '../layout.js';

const { half, cell, res: N } = WORLD, f = (x) => x.toFixed(6);
export function landMaps(G) {
  const T = G.terrain, U = G.ground?.maps?.uniforms,
    mk = (data, format, type, filter) => {
      const t = new THREE.DataTexture(data, N, N, format, type);
      t.minFilter = t.magFilter = filter;
      t.needsUpdate = true;
      return t;
    };
  const h = U?.tHeight?.value, a = U?.tMaskA?.value, ok = (t, type) => t?.isDataTexture && t.type === type && t.image.width === N;
  return {
    uGndH: { value: ok(h, THREE.FloatType) ? h : mk(T.heights, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter) },
    uGndA: { value: ok(a, THREE.UnsignedByteType) ? a : mk(T.mapA, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter) },
  };
}
/** gndY(xz) = terrain.heightAt; gndLin = cheaper, good to a few centimetres; gndMap = forest, deciduous, grass, rock. */
export const GLSL_LAND = /* glsl */ `
uniform highp sampler2D uGndH; uniform sampler2D uGndA;
float gTex(ivec2 p){ return texelFetch(uGndH, clamp(p, ivec2(0), ivec2(${N - 1})), 0).r; }
vec4 gW(float t) {
  float a = t * t, b = a * t;
  return vec4(-0.5 * t + a - 0.5 * b, 1.0 - 2.5 * a + 1.5 * b, 0.5 * t + 2.0 * a - 1.5 * b, -0.5 * a + 0.5 * b);
}
float gRow(ivec2 p, vec4 w){ return dot(w, vec4(gTex(p - ivec2(1, 0)), gTex(p), gTex(p + ivec2(1, 0)), gTex(p + ivec2(2, 0)))); }
float gndY(vec2 xz) {
  vec2 g = (xz + ${f(half)}) * ${f(1 / cell)}; ivec2 i = ivec2(floor(g)); vec2 t = g - vec2(i); vec4 x = gW(t.x);
  return dot(gW(t.y), vec4(gRow(i - ivec2(0, 1), x), gRow(i, x), gRow(i + ivec2(0, 1), x), gRow(i + ivec2(0, 2), x)));
}
float gndLin(vec2 xz) {
  vec2 g = (xz + ${f(half)}) * ${f(1 / cell)}; ivec2 i = ivec2(floor(g)); vec2 t = g - vec2(i);
  return mix(mix(gTex(i), gTex(i + ivec2(1, 0)), t.x), mix(gTex(i + ivec2(0, 1)), gTex(i + ivec2(1, 1)), t.x), t.y);
}
vec4 gndMap(vec2 xz){ return textureLod(uGndA, (xz + ${f(half + cell / 2)}) * ${(1 / (N * cell)).toFixed(9)}, 0.0); }
`;
