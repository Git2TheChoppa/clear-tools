// Valley-wide data maps for the ground shaders, made once from the heightfield. One texel per 2 m height sample unless noted.
//   height   R32F     ground height (read with texelFetch, filtered by hand so it matches terrain.heightAt)
//   macro    RGBA16F  normal x, normal z, water level, hollowness (+ in dips, - on humps)
//   lines    RGBA16F  signed metres to the road centre line, signed metres to the shoreline (- in the water), stoniness, distance to the creek
//   maskA/B  RGBA8    the heightfield's own biome maps, without grass where the creek runs (the vegetation plants by this texture)
//   canopy   RGBA8    conifer crowns, broadleaf crowns, crown height / 32 m, trunk closeness. Filled in once the trees exist
import * as THREE from 'three';
import { clamp, lerp, smooth, noise2, ridged2 } from '../../core/math.js';
import { WORLD, RIVER_IN, RIVER_OUT } from '../layout.js';
import { road, riverIn, riverOut, lakeSD } from '../heightfield.js';

const { half, res: N, cell } = WORLD, BROADLEAF = /birch|aspen|alder|willow|maple|poplar|apple|shrub/;
const toHalf = THREE.DataUtils.toHalfFloat;
function texture(data, format, type, linear = true, mips = false) { const t = new THREE.DataTexture(data, N, N, format, type); t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = !linear ? THREE.NearestFilter : mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.needsUpdate = true; return t; }

/** Walk every map cell within `reach` metres of a polyline: fn(cell index, signed distance, point index, t along the segment). */
export function alongLine(line, reach, fn) {
  for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s], [bx, bz] = line[s + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, l = Math.sqrt(l2);
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach + half) / cell)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + reach + half) / cell)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach + half) / cell)), j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + reach + half) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i * cell - half - ax, pz = j * cell - half - az, t = clamp((px * ex + pz * ez) / l2), d = Math.hypot(px - ex * t, pz - ez * t); if (d <= reach) fn(j * N + i, d * ((ex * pz - ez * px) / l < 0 ? -1 : 1), s, t); }
  }
}

/** The valley's walls are steep from end to end, yet woods and heath hold on to most of them and only the worst parts are bare rock.
 *  Fills out with: how much of a wall this is, bare rock, broadleaf among the trees, each 0..1. */
export function wallAt(x, z, slope, out) {
  out[0] = smooth(0, 14, Math.max(Math.hypot(x, z) - 448, Math.max(Math.abs(x), Math.abs(z)) - 452));
  if (out[0] > 0) { out[1] = smooth(0.62, 0.86, ridged2(x * 0.016 + 7, z * 0.016 - 3, 4) * 0.9 + (slope - 1) * 0.55); out[2] = smooth(0.02, 0.2, noise2(x * 0.0085 + 9, z * 0.0085 - 4)); }
  return out;
}

export function buildMaps(G) {
  const T = G.terrain, H = T.heights, n2 = N * N;
  // ---- distances to the lines ----
  const roadD = new Float32Array(n2).fill(24), creekD = new Float32Array(n2).fill(40), level = new Float32Array(n2), riverD = new Float32Array(n2).fill(40);
  alongLine(road, 22, (k, d) => { if (Math.abs(d) < Math.abs(roadD[k])) roadD[k] = d; });
  // the far left of the road is as far left as it gets, not suddenly far right: filtering between the two would draw a second road
  { const todo = []; for (let k = 0; k < n2; k++) if (roadD[k] < -20) todo.push(k); while (todo.length) { const k = todo.pop(), i = k % N; for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < n2 && roadD[q] === 24) { roadD[q] = -24; todo.push(q); } } }
  alongLine(riverIn, 26, (k, d, s, t) => { d = Math.abs(d); if (d < creekD[k]) { creekD[k] = d; level[k] = Math.max(0, riverIn[s][2] + (riverIn[s + 1][2] - riverIn[s][2]) * t - 0.12) * (1 - smooth(20, 26, d)); } });
  alongLine(riverOut, 26, (k, d) => { riverD[k] = Math.min(riverD[k], Math.abs(d)); });
  // ---- signed distance to the waterline: exact next to it, then spread outwards in two sweeps ----
  const shore = new Float32Array(n2).fill(1e3), wet = (k) => H[k] < level[k];
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, w = wet(k); if (w !== wet(k - 1) || w !== wet(k + 1) || w !== wet(k - N) || w !== wet(k + N)) { const g = Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) / (2 * cell); shore[k] = Math.min(2.2, Math.abs(H[k] - level[k]) / Math.max(g, 0.02)); } }
  const D = cell, E = cell * Math.SQRT2;
  for (let j = 1; j < N; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; shore[k] = Math.min(shore[k], shore[k - 1] + D, shore[k - N] + D, shore[k - N - 1] + E, shore[k - N + 1] + E); }
  for (let j = N - 2; j >= 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; shore[k] = Math.min(shore[k], shore[k + 1] + D, shore[k + N] + D, shore[k + N + 1] + E, shore[k + N - 1] + E); }
  // ---- hollows: how far below the local average the ground lies ----
  const blur = H.slice(), tmp = new Float32Array(n2), R = 4;
  for (const [src, dst, step, line] of [[blur, tmp, 1, N], [tmp, blur, N, 1]]) for (let a = 0; a < N; a++) { let s = 0; const o = a * line; for (let q = -R; q <= R; q++) s += src[o + clamp(q, 0, N - 1) * step]; for (let b = 0; b < N; b++) { dst[o + b * step] = s / (2 * R + 1); s += src[o + Math.min(N - 1, b + R + 1) * step] - src[o + Math.max(0, b - R) * step]; } }

  const macro = new Uint16Array(n2 * 4), lines = new Uint16Array(n2 * 4), biome = T.mapA.slice(), wall = [0, 0, 0];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, o = k * 4, x = i * cell - half, z = j * cell - half; const hx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / (2 * cell), hz = (H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i]) / (2 * cell), l = Math.sqrt(1 + hx * hx + hz * hz);
    macro[o] = toHalf(-hx / l); macro[o + 1] = toHalf(-hz / l); macro[o + 2] = toHalf(level[k]); macro[o + 3] = toHalf(clamp((blur[k] - H[k]) / 0.55, -1, 1));
    // stones: the creek bed and its banks, parts of the lake shore, a little on the outlet. Bogs have none
    const beach = Math.abs(shore[k]) > 10 || lakeSD(x, z) > 14 ? 0 : smooth(0.05, 0.5, noise2(x * 0.021 + 40, z * 0.021 - 7)) * (1 - smooth(2, 9, Math.abs(shore[k] - 1)));
    const stony = Math.max(1 - smooth(RIVER_IN.w * 0.9, RIVER_IN.w * 1.75, creekD[k]), beach, 0.55 * (1 - smooth(RIVER_OUT.w * 0.5, RIVER_OUT.w * 1.1, riverD[k])));
    lines[o] = toHalf(roadD[k]); lines[o + 1] = toHalf(wet(k) ? -shore[k] : shore[k]); lines[o + 2] = toHalf(stony); lines[o + 3] = toHalf(creekD[k]);
    if (creekD[k] < 20) biome[o + 2] *= smooth(0.02, 0.30, H[k] - level[k]);
    const w = wallAt(x, z, Math.hypot(hx, hz), wall)[0], burnt = T.mapB[o + 2] / 255;
    if (w > 0) [205 * (1 - wall[1]), 255 * wall[2], 110 * (1 - wall[1]), 255 * wall[1]].forEach((v, c) => { biome[o + c] = lerp(biome[o + c], v, w); });
    if (burnt > 0) biome[o + 2] *= 1 - 0.94 * burnt * smooth(-0.3, 0.12, noise2(x * 0.05 + 5, z * 0.05));
  }
  const canopyData = new Uint8Array(n2 * 4), F = THREE;
  const M = {
    height: texture(H, F.RedFormat, F.FloatType, false), macro: texture(macro, F.RGBAFormat, F.HalfFloatType), lines: texture(lines, F.RGBAFormat, F.HalfFloatType),
    maskA: texture(biome, F.RGBAFormat, F.UnsignedByteType, true, true), maskB: texture(T.mapB, F.RGBAFormat, F.UnsignedByteType, true, true), canopy: texture(canopyData, F.RGBAFormat, F.UnsignedByteType, true, true),
    level, shore, creekD,
    /** Stamp the crowns of the real trees. Without any, the forest map stands in. */
    setTrees(trees) {
      const c = canopyData; c.fill(0); const put = (o, v) => { if (v > c[o]) c[o] = v; };
      if (!trees?.length) for (let k = 0, o = 0; k < n2; k++, o += 4) { const f = T.mapA[o] / 255, d = T.mapA[o + 1] / 255; c[o] = 255 * f * (1 - d); c[o + 1] = 255 * f * d; c[o + 2] = f > 0.3 ? 110 : 0; }
      else for (const t of trees) {
        if (t.standing === false) continue; const soft = BROADLEAF.test(t.kind), h = t.h || 12, rad = Math.max(1.6, h * (soft ? 0.24 : 0.17)), reach = rad * 1.5 + cell, u = (t.x + half) / cell, v = (t.z + half) / cell, n = Math.ceil(reach / cell);
        for (let j = Math.max(0, Math.floor(v) - n); j <= Math.min(N - 1, Math.ceil(v) + n); j++) for (let i = Math.max(0, Math.floor(u) - n); i <= Math.min(N - 1, Math.ceil(u) + n); i++) {
          const d = Math.hypot(i - u, j - v) * cell, o = (j * N + i) * 4; if (d > reach) continue; put(o + (soft ? 1 : 0), 255 * (1 - smooth(rad * 0.55, reach, d))); if (d < rad + cell * 0.6) put(o + 2, Math.min(255, (h / 32) * 255 * (soft ? 1 - 0.45 * (d / rad) ** 2 : 1 - 0.72 * Math.min(1, d / rad)))); put(o + 3, 255 * (1 - smooth(0.4, 2.4, d)));
        }
      }
      M.canopy.needsUpdate = true;
    },
  };
  M.setTrees(null);
  /** The samplers every ground shader shares. */
  M.uniforms = { tHeight: { value: M.height }, tMacro: { value: M.macro }, tLines: { value: M.lines }, tMaskA: { value: M.maskA }, tMaskB: { value: M.maskB }, tCanopy: { value: M.canopy } };
  return M;
}

/** GLSL: map texture coordinate of a world xz. */
export const MAP_UV = `
#define MAP_UV(xz) (((xz) + ${(half + cell / 2).toFixed(1)}) * ${(1 / (N * cell)).toFixed(9)})
`;
/** GLSL: ground height at a world point. groundCR matches terrain.heightAt; groundLin is the cheap bilinear version. */
export const GLSL_HEIGHT = /* glsl */`
uniform highp sampler2D tHeight;
float hTexel(ivec2 p){ return texelFetch(tHeight, clamp(p, ivec2(0), ivec2(${N - 1})), 0).r; }
vec4 crWeights(float t){ float t2 = t * t, t3 = t2 * t; return vec4(-0.5 * t + t2 - 0.5 * t3, 1.0 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2.0 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3); }
float crRow(ivec2 p, vec4 w){ return dot(w, vec4(hTexel(p + ivec2(-1, 0)), hTexel(p), hTexel(p + ivec2(1, 0)), hTexel(p + ivec2(2, 0)))); }
float groundCR(vec2 xz){ vec2 f = clamp((xz + ${half.toFixed(1)}) * ${(1 / cell).toFixed(3)}, vec2(1.0), vec2(${(N - 2.001).toFixed(3)})); ivec2 i = ivec2(f); vec2 t = f - vec2(i); vec4 wx = crWeights(t.x), wz = crWeights(t.y);
  return dot(wz, vec4(crRow(i + ivec2(0, -1), wx), crRow(i, wx), crRow(i + ivec2(0, 1), wx), crRow(i + ivec2(0, 2), wx))); }
float groundLin(vec2 xz){ vec2 f = clamp((xz + ${half.toFixed(1)}) * ${(1 / cell).toFixed(3)}, vec2(0.0), vec2(${(N - 1.001).toFixed(3)})); ivec2 i = ivec2(f); vec2 t = f - vec2(i); return mix(mix(hTexel(i), hTexel(i + ivec2(1, 0)), t.x), mix(hTexel(i + ivec2(0, 1)), hTexel(i + ivec2(1, 1)), t.x), t.y); }
`;
