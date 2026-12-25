// A restrained colour grade per season and hour: shadow tint, highlight tint (display units, about +-0.05), contrast 0..1, saturation.
import { lerp, smooth } from '../../core/math.js';

const DAY = [
  // shadows, contrast, highlights, saturation
  [[0, 0.004, 0.012], 0.16, [0.012, 0.004, -0.01], 1.17], // autumn: amber lights, slightly cool darks
  [[-0.004, 0.003, 0.018], 0.2, [0, 0.002, 0.004], 1.12], // winter: clean and cold
  [[0, 0.006, 0.006], 0.12, [0.006, 0.006, -0.006], 1.16], // spring: fresh
  [[0.004, 0.004, 0.004], 0.15, [0.012, 0.006, -0.012], 1.17] // summer: warm haze
];
const NIGHT = [[-0.006, 0, 0.022], 0.1, [-0.006, 0, 0.012], 1.08];
/** Added while the sun is low: shadows, highlights. */
const GOLD = [
  [0.004, -0.003, 0.01],
  [0.012, 0, -0.01]
];
const out = { shade: [0, 0, 0, 0], light: [0, 0, 0, 1] };
export function gradeFor(G) {
  const w = G.u.uSeason.value,
    n = G.env.night,
    lid = Math.max(G.env.rain, G.env.snowfall),
    gold = smooth(14, 4, G.sky?.elevation ?? 30) * (1 - n) * (1 - lid);
  for (let k = 0; k < 3; k++) {
    let a = 0,
      b = 0;
    for (let s = 0; s < 4; s++) {
      a += DAY[s][0][k] * w[s];
      b += DAY[s][2][k] * w[s];
    }
    out.shade[k] = lerp(a, NIGHT[0][k], n) + GOLD[0][k] * gold;
    out.light[k] = lerp(b, NIGHT[2][k], n) * (1 - 0.6 * lid) + GOLD[1][k] * gold;
  }
  let c = 0,
    s = 0;
  for (let i = 0; i < 4; i++) {
    c += DAY[i][1] * w[i];
    s += DAY[i][3] * w[i];
  }
  out.shade[3] = lerp(c, NIGHT[1], n) * (1 - 0.3 * lid);
  out.light[3] = lerp(s, NIGHT[3], n) * (1 - 0.12 * lid);
  return out;
}
