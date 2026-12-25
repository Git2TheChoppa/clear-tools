// Decides where every tree stands. Seeded, so everyone gets the same valley.
import { RNG, TAU, clamp, lerp, smooth, fbm2, noise2 } from '../../core/math.js';
import { PLACES, WALLOWS, STANDS, PULLOFFS, ISLAND } from '../layout.js';
import { wallAt } from '../ground/maps.js';
import { TREE } from './trees.js';

/** Loose grid for "is anything within d of here" questions. */
class Crowd {
  constructor(cell = 6, half = 540) {
    this.c = cell;
    this.h = half;
    this.w = Math.ceil((half * 2) / cell);
    this.map = new Map();
  }
  add(x, z, r) {
    const k = Math.floor((z + this.h) / this.c) * this.w + Math.floor((x + this.h) / this.c), a = this.map.get(k);
    if (a) a.push(x, z, r);
    else this.map.set(k, [x, z, r]);
  }
  /** True when a circle of radius r would come closer than the sum of radii to something. */
  hits(x, z, r) {
    const n = Math.ceil((r + 4) / this.c), i = Math.floor((x + this.h) / this.c), j = Math.floor((z + this.h) / this.c);
    for (let b = j - n; b <= j + n; b++)
      for (let a = i - n; a <= i + n; a++) {
        const q = this.map.get(b * this.w + a);
        if (q)
          for (let k = 0; k < q.length; k += 3) {
            const dx = q[k] - x, dz = q[k + 1] - z, d = q[k + 2] + r;
            if (dx * dx + dz * dz < d * d) return true;
          }
      }
    return false;
  }
}
/** Distance in metres to the nearest spot that must stay open (named places, wallows, pull-offs); negative inside one. */
export function openness(x, z, pads = 1) {
  let d = 1e9;
  for (const k in PLACES) {
    const p = PLACES[k];
    d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r * pads);
  }
  for (const w of WALLOWS) d = Math.min(d, Math.hypot(x - w.x, z - w.z) - w.r - 1.5);
  for (const p of PULLOFFS) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - 7.5);
  return d;
}

const pickBy = (r, table) => {
  let s = 0;
  for (const [, w] of table) s += w;
  let q = r.next() * s;
  for (const [id, w] of table) {
    q -= w;
    if (q <= 0) return id;
  }
  return table[0][0];
};
/** Conifers and broadleaf trees of each territory, as [model, weight]. */
const CONIFER = [
  [
    ['spruceOpen', 5],
    ['spruceTall', 3],
    ['pineWhite', 2],
    ['pineRed', 1],
  ],
  [
    ['spruceOpen', 6],
    ['pineWhite', 1],
    ['spruceYoung', 3],
  ],
  [
    ['spruceOpen', 4],
    ['spruceTall', 4],
    ['spruceYoung', 4],
  ],
  [
    ['spruceTall', 7],
    ['blackA', 6],
    ['spruceOpen', 3],
  ],
  [
    ['pineJack', 6],
    ['spruceOpen', 3],
    ['pineWhite', 1.5],
    ['blackA', 1],
  ],
  [
    ['burntA', 7],
    ['burntB', 4],
    ['snagA', 1],
    ['spruceYoung', 1],
  ],
  [
    ['blackB', 7],
    ['blackA', 3],
    ['snagB', 0.4],
  ],
  [
    ['pineRed', 7],
    ['pineWhite', 3.5],
    ['pineJack', 2.5],
  ],
];
const LEAFY = [
  [
    ['birchA', 4],
    ['birchClump', 3],
    ['birchYoung', 2],
    ['aspenB', 1],
  ],
  [
    ['aspenA', 4],
    ['aspenB', 4],
    ['birchClump', 1],
  ],
  [
    ['birchA', 7],
    ['birchClump', 3.5],
    ['birchYoung', 1.4],
    ['aspenA', 0.8],
  ],
  [
    ['birchYoung', 2],
    ['birchA', 1],
  ],
  [
    ['birchYoung', 3],
    ['birchClump', 1],
    ['aspenB', 2],
  ],
  [
    ['burntA', 4],
    ['burntB', 2],
    ['birchYoung', 2.5],
    ['aspenB', 2],
  ],
  [['birchYoung', 1]],
  [
    ['birchA', 2],
    ['aspenA', 2],
    ['birchYoung', 1],
  ],
];

export const STRIDE = 16;
/** Returns {trees, data}: gameplay records plus 16 numbers per tree for the shaders (see material.js). */
export function plantTrees(G, lib) {
  const T = G.terrain, r = new RNG(61803), trees = [], crowd = new Crowd(6), data = new Float32Array(12000 * STRIDE);
  const dens = (x, z) => T.forestAt(x, z), wall = [0, 0, 0];
  function put(x, z, id, s, extra = {}) {
    if (trees.length >= 12000) return null;
    const m = lib[TREE[id]], sxz = s * (extra.fat || 1) * r.range(0.9, 1.1), sy = s * (extra.tall || 1) * r.range(0.93, 1.07),
      y = T.heightAt(x, z) - 0.04 - Math.min(0.5, T.slopeAt(x, z)) * m.r * 1.5, i = trees.length, o = i * STRIDE, seed = extra.seed ?? r.next();
    const t = { id: i, x, y, z, r: Math.max(0.02, m.r * sxz), h: m.H * sy, kind: m.species, scale: s, standing: true, col: null, model: TREE[id], sx: sxz, sy };
    if (extra.stand !== undefined) t.stand = extra.stand;
    const lean = m.species === 'burnt' || m.species === 'snag' ? r.range(0.01, 0.07) + (r.next() < 0.16 ? r.range(0.08, 0.3) : 0) : 0;
    data.set([x, y, z, r.range(0, TAU), sxz, sy, 64 + Math.min(0.998, seed), m.imp, 1, lean ? r.range(0, TAU) : 0, lean, 0, 0, -9, 0, 0], o);
    trees.push(t);
    return t;
  }
  // ---- fixed points: hunters' trees, the orchard, the island ----
  for (const s of STANDS) {
    const t = put(s.x, s.z, 'pineRed', 1, { stand: s.id, tall: 0.88 });
    t.r = 0.34;
    t.sx = data[t.id * STRIDE + 4] = 0.34 / lib[TREE.pineRed].r;
    crowd.add(s.x, s.z, 2.6);
  }
  {
    const p = PLACES.orchard, a = 0.42;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        if (r.next() < 0.36) continue;
        const u = i * 9.3 + r.gauss() * 1.9, v = j * 8.6 + r.gauss() * 1.9, x = p.x + u * Math.cos(a) - v * Math.sin(a),
          z = p.z + u * Math.sin(a) + v * Math.cos(a);
        if (Math.hypot(x - p.x, z - p.z) > p.r - 1 || crowd.hits(x, z, 3) || T.roadAt(x, z) > 0.05) continue;
        put(x, z, 'apple', r.range(0.82, 1.15));
        crowd.add(x, z, 2.4);
      }
  }
  for (let i = 0; i < 60; i++) {
    const a = r.range(0, TAU), d = r.range(8, ISLAND.r * 1.25), x = ISLAND.x + Math.cos(a) * d, z = ISLAND.z + Math.sin(a) * d;
    if (T.heightAt(x, z) < 0.5 || Math.hypot(x - PLACES.throne.x, z - PLACES.throne.z) < PLACES.throne.r || crowd.hits(x, z, 1.2)) continue;
    put(x, z, r.pick(['pineWhite', 'pineJack', 'birchClump', 'spruceOpen', 'birchYoung']), r.range(0.55, 0.85));
    crowd.add(x, z, 1.2);
  }
  // ---- the forest ----
  const NMAX = 11000, tries = 60000;
  for (let n = 0; n < tries && trees.length < NMAX; n++) {
    const rad = Math.sqrt(r.next()) * 519, ang = r.next() * TAU, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad, rim = smooth(452, 474, rad);
    if (Math.abs(x) > 516 || Math.abs(z) > 516) continue;
    let f = dens(x, z);
    const slope = T.slopeAt(x, z);
    if (rim > 0) f = lerp(f, 0.8 * (1 - wallAt(x, z, slope, wall)[1]) * smooth(3, 1.8, slope), rim);
    if (f < 0.03) continue;
    const glade = fbm2(x * 0.0135 + 5.1, z * 0.0135 - 2.7, 3), clump = noise2(x * 0.052 - 11, z * 0.052 + 4), terr = T.territoryAt(x, z), shore = T.lakeSD(x, z);
    let k = smooth(0.1, 0.78, f + clump * 0.24) * [1.25, 1, 0.95, 0.9, 1.1, 0.8, 0.8, 0.9][terr];
    k *= 1 - 0.94 * smooth(-0.16, -0.32, glade);
    k *= lerp(0.3, 1, smooth(4, 26, shore)) * lerp(1, 0.75, rim);
    if (r.next() > k) continue;
    const open = openness(x, z);
    if (open < 0.5 || (open < 6 && r.next() > open / 6) || T.roadAt(x, z) > 0.02 || T.waterDepthAt(x, z) > 0 || T.heightAt(x, z) < 0.12) continue;
    const dec = lerp(smooth(0.32, 0.68, T.decidAt(x, z) + noise2(x * 0.03 + 60, z * 0.03) * 0.22), wall[2], rim), age = fbm2(x * 0.018 - 44, z * 0.018 + 13, 2),
      dense = f > 0.55 && clump > -0.1, thicket = noise2(x * 0.034 + 21, z * 0.034 - 33) > 0.42 && f > 0.2 && terr !== 5 && terr !== 7;
    let id, s = lerp(0.78, 1.12, clamp(0.5 + age * 0.9)) * r.range(0.82, 1.16);
    const leafy = r.next() < dec;
    if (thicket && r.next() < 0.82) {
      id = leafy ? (r.next() < 0.55 ? 'sapBirch' : 'sapAspen') : r.next() < 0.5 ? 'spruceYoung' : 'sapSpruce';
      if (id === 'spruceYoung') s *= r.range(0.45, 0.8);
    } else if (r.next() < 0.026 && terr !== 5) id = r.next() < 0.6 ? 'snagA' : 'snagB';
    else {
      id = pickBy(r, (leafy ? LEAFY : CONIFER)[terr]);
      if (id === 'spruceOpen' && dense && r.next() < 0.6) id = 'spruceTall';
      if (id === 'spruceTall' && !dense) id = 'spruceOpen';
    }
    if (r.next() < 0.1 && terr !== 5 && f > 0.25) id = leafy ? r.pick(['sapBirch', 'sapAspen']) : r.pick(['sapSpruce', 'sapPine']);
    if (terr === 6) s *= r.range(0.55, 0.95);
    if (rim > 0) s *= lerp(1, 0.82, rim);
    const m = lib[TREE[id]], need = m.sap ? 0.55 : clamp(m.R * s * (dense ? 0.52 : 0.75) + 0.25, 0.8, 3.2);
    if (crowd.hits(x, z, need)) continue;
    if (put(x, z, id, s)) crowd.add(x, z, need);
  }
  const N = trees.length;
  for (let i = 0; i < N; i++) {
    const t = trees[i];
    let c = 0;
    for (const [a, b] of [
      [0, 0],
      [6, 0],
      [-6, 0],
      [0, 6],
      [0, -6],
      [9, 9],
      [-9, 9],
      [9, -9],
      [-9, -9],
    ])
      c += dens(t.x + a, t.z + b);
    data[i * STRIDE + 14] = clamp((c / 9) * 1.15);
  }
  for (const t of trees) t.col = G.colliders.addCylinder({ x: t.x, z: t.z, r: t.r, h: t.h, y: t.y, kind: 'tree', ref: t, soft: t.r < 0.07 });
  return { trees, data: data.slice(0, N * STRIDE), crowd };
}
