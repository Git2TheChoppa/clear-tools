// Seasonal colours shared by ground, grass, trees and props, so distant ground matches the grass that stands on it. Linear RGB albedo.
// Order: autumn, winter, spring, summer.
export const PALETTE = {
  grassBase: [[0.115, 0.083, 0.03], [0.13, 0.105, 0.06], [0.062, 0.078, 0.022], [0.05, 0.075, 0.02]],     // near the roots / short
  grassTip: [[0.36, 0.25, 0.085], [0.3, 0.25, 0.15], [0.17, 0.235, 0.055], [0.17, 0.23, 0.06]],           // blade tips, seed heads
  litter: [[0.17, 0.092, 0.03], [0.09, 0.07, 0.05], [0.085, 0.06, 0.036], [0.075, 0.055, 0.03]],           // under broadleaf trees
  needles: [[0.072, 0.048, 0.028], [0.07, 0.05, 0.034], [0.066, 0.048, 0.027], [0.066, 0.046, 0.026]],    // under conifers
  moss: [[0.062, 0.072, 0.018], [0.05, 0.06, 0.025], [0.058, 0.088, 0.018], [0.05, 0.08, 0.018]],
  birch: [[0.62, 0.36, 0.03], [0.3, 0.2, 0.08], [0.2, 0.3, 0.045], [0.085, 0.17, 0.03]],                   // birch and aspen leaves
  birchAlt: [[0.52, 0.16, 0.022], [0.25, 0.17, 0.08], [0.26, 0.34, 0.06], [0.1, 0.19, 0.035]],
  shrub: [[0.36, 0.085, 0.03], [0.14, 0.095, 0.06], [0.12, 0.19, 0.035], [0.07, 0.13, 0.026]],              // willow, dwarf birch, blueberry
  spruce: [[0.028, 0.048, 0.024], [0.026, 0.042, 0.027], [0.032, 0.058, 0.024], [0.03, 0.055, 0.023]],
  pine: [[0.045, 0.066, 0.026], [0.04, 0.056, 0.03], [0.05, 0.078, 0.026], [0.048, 0.075, 0.026]],
  reed: [[0.34, 0.23, 0.09], [0.3, 0.23, 0.13], [0.14, 0.17, 0.045], [0.13, 0.17, 0.05]],
};
/** Blend by the live season weights in G.u.uSeason. */
export function seasonal(G, key, out = [0, 0, 0]) { const w = G.u.uSeason.value, p = PALETTE[key]; for (let k = 0; k < 3; k++) out[k] = p[0][k] * w[0] + p[1][k] * w[1] + p[2][k] * w[2] + p[3][k] * w[3]; return out; }
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`; const fn = (name, key) => `vec3 ${name}(){ return ${v3(PALETTE[key][0])} * uSeason.x + ${v3(PALETTE[key][1])} * uSeason.y + ${v3(PALETTE[key][2])} * uSeason.z + ${v3(PALETTE[key][3])} * uSeason.w; }`;
/** GLSL: palGrassBase() palGrassTip() palLitter() palNeedles() palMoss() palBirch() palBirchAlt() palShrub() palSpruce() palPine() palReed(), plus grassTint(worldXZ, height01).
 *  Needs uSeason (GLSL_GLOBALS) and vnoise (GLSL_SHARED) declared before it. */
export const GLSL_PALETTE = `
#ifndef HOBH_PALETTE
#define HOBH_PALETTE
${[['palGrassBase', 'grassBase'], ['palGrassTip', 'grassTip'], ['palLitter', 'litter'], ['palNeedles', 'needles'], ['palMoss', 'moss'], ['palBirch', 'birch'], ['palBirchAlt', 'birchAlt'], ['palShrub', 'shrub'], ['palSpruce', 'spruce'], ['palPine', 'pine'], ['palReed', 'reed']].map(([a, b]) => fn(a, b)).join('\n')}
// Colour of a grass blade standing at a world position; h = 0 root, 1 tip. The ground shader uses h of about 0.55 for grass seen from afar.
vec3 grassTint(vec2 wxz, float h){ float big = vnoise(wxz * 0.021), mid = vnoise(wxz * 0.13 + 31.0); vec3 a = palGrassBase(), b = palGrassTip(); vec3 c = mix(a, b, clamp(h * 1.05, 0.0, 1.0)); c = mix(c, mix(palMoss() * 1.5, c * 1.18, h), smoothstep(0.55, 0.85, big) * 0.55); return c * mix(0.82, 1.16, mid); }
#endif
`;
