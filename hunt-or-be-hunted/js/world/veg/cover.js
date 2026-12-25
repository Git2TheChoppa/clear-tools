// Ground cover: ferns, berry carpets, dwarf birch, bunchberry, sedges, cattails, twigs. Grown from a seed in 12 m squares as the camera gets near and
// forgotten again behind it, so the whole valley is covered at the cost of what you can see.
import { RNG, TAU, clamp, smooth, noise2, hash2 } from '../../core/math.js';
import { pack } from './batch.js';

const S = 12, STRIDE = 16, REACH = 58, PER_M2 = 1.5, NEW_PER_FRAME = 5;
/** How thickly each kind grows at a spot, in plants per square metre. Fills `out` (same order as IDS) and returns the total. */
const IDS = ['fern', 'berry', 'shrub', 'bunch', 'tussock', 'cattail', 'fireweed', 'litter', 'cobbles', 'mushroom', 'seedling'],
  BURIED = { fern: 1, berry: 1, bunch: 1, mushroom: 1, litter: 1, cobbles: 1 }, TALL = { cattail: 1, shrub: 1, seedling: 1, fireweed: 1 },
  NONE = new Float32Array(IDS.length);
function habitat(T, x, z, out) {
  out.set(NONE);
  const road = T.roadAt(x, z);
  if (road > 0.12) return 0;
  const depth = T.waterDepthAt(x, z), n1 = noise2(x * 0.055 + 13, z * 0.055), n2 = noise2(x * 0.083 - 40, z * 0.083 + 22), n3 = noise2(x * 0.31, z * 0.31),
    sd = T.lakeSD(x, z);
  if (depth > 0) {
    if (depth < 0.75) {
      out[5] = 0.95 * smooth(0.02, 0.3, n1 + n3 * 0.2) * smooth(0.75, 0.4, depth);
      out[4] = 0.3 * smooth(0.25, 0.08, depth);
    }
    return out[4] + out[5];
  }
  const f = T.forestAt(x, z), d = T.decidAt(x, z), wet = T.wetAt(x, z), rock = T.rockAt(x, z), t = T.territoryAt(x, z), sand = T.sandAt(x, z), leafy = f * d,
    dark = f * (1 - d), A = smooth(-0.05, 0.4, n1 + n3 * 0.35), B = smooth(0.0, 0.45, n2 + n3 * 0.4), C = smooth(0.05, 0.42, -n1 + n3 * 0.3),
    burn = t === 5 ? 1 : 0, bog = t === 6 ? 1 : 0, ridge = t === 4 ? 1 : 0, pines = t === 7 ? 1 : 0;
  out[0] = (leafy * 0.95 + dark * 0.55) * A * (1 - burn) * (1 - pines * 0.7);
  out[1] = (dark * 0.35 + leafy * 0.12 + pines * 0.95 * smooth(0.2, 0.5, f) + ridge * 0.7 + bog * 0.35) * C * (1 - burn) * (1 - rock);
  out[2] = (bog * 0.42 + ridge * 0.34 + leafy * 0.08 + smooth(0.45, 0.75, wet) * 0.2) * B;
  out[3] = (dark * 0.5 + leafy * 0.35) * B * (1 - burn) * (1 - A * 0.6);
  out[4] = smooth(0.35, 0.8, wet) * (0.5 * smooth(-0.1, 0.35, n2) + bog * 0.35) * (1 - f) + (t === 1 ? 0.012 : 0);
  out[6] = burn * 0.85 * smooth(-0.05, 0.3, n1) + (t === 1 || t === 0 ? 0.05 * smooth(0.3, 0.5, n2) : 0);
  out[7] = f * 0.2 + burn * 0.12;
  out[8] = rock * 0.22 + smooth(7, 2, Math.abs(sd)) * 0.35 * smooth(-0.1, 0.3, n2) + sand * 0.05;
  out[9] = (leafy + dark) * 0.02;
  out[10] = (dark * 0.16 * smooth(0.1, 0.5, n2 + n3 * 0.5) + burn * 0.035 + ridge * 0.03) * (1 - rock) + smooth(0.02, 0.2, f) * smooth(0.5, 0.25, f) * 0.02;
  const steep = T.slopeAt(x, z), s = steep > 1 ? 0.3 : 1;
  out[8] *= smooth(0.55, 0.2, steep); // a handful of stones is a level thing: on a slope half of them hang in the air
  let sum = 0;
  for (let i = 0; i < IDS.length; i++) sum += out[i] *= s;
  return sum;
}

export class Cover {
  constructor(G, plants, sun) {
    this.G = G;
    this.sun = sun;
    this.kinds = IDS.map((id) => plants[id]);
    this.cells = new Map();
    this.stamp = 0;
    this.first = true;
    this.w = new Float32Array(IDS.length);
    this.stage = G.terrain.shore(-2.46, -5.5); // the bull and the sign of the title scene (js/game/flow.js); nothing tall may stand in front of them
    this.equip();
  }
  equip() {
    const Q = this.G.quality;
    this.density = { low: 0.3, medium: 0.65, high: 1, ultra: 1.15 }[Q.tier] || 1;
    this.reach = REACH * ({ low: 0.6, medium: 0.8, high: 1, ultra: 1.25 }[Q.tier] || 1);
    this.cells.clear();
    this.first = true;
  }
  _grow(i, j) {
    const G = this.G, T = G.terrain, r = new RNG((hash2(i + 700, j - 300) * 4294967296) >>> 0), n = Math.round(S * S * PER_M2 * Math.min(1, this.density)),
      buf = new Float32Array(n * STRIDE), kind = [], x0 = i * S, z0 = j * S,
      solid = G.colliders.query(x0 + S / 2, z0 + S / 2, S * 0.75).filter((c) => c.kind !== 'tree');
    let m = 0, y0 = 1e9, y1 = -1e9;
    if (Math.abs(x0) < 530 && Math.abs(z0) < 530)
      for (let k = 0; k < n; k++) {
        const x = x0 + r.next() * S, z = z0 + r.next() * S, u = r.next() * PER_M2, a = r.next(), s = r.next(), seed = r.next(), sum = habitat(T, x, z, this.w);
        if (u > sum) continue;
        let id = 0, q = u;
        while (id < IDS.length - 1 && q > this.w[id]) q -= this.w[id++];
        if (solid.some((c) => G.colliders.dist(c, x, z) < 0.25)) continue;
        if (IDS[id] === 'cattail') { const f = T.flowAt(x, z); if (f.x || f.z) continue; } // they like it still
        if (TALL[IDS[id]] && Math.hypot(x - this.stage.x, z - this.stage.z) < 14) continue;
        const y = T.heightAt(x, z) - 0.02 + (IDS[id] === 'cattail' ? 0.5 : 0),
          size = [0.95, 0.95, 0.85, 1.1, 0.95, 1, 1, 1, 1, 0.9, 0.85][id] * (0.68 + 0.66 * s), o = m++ * STRIDE;
        buf.set([x, y, z, a * TAU, size, size * (0.85 + 0.3 * ((a * 7) % 1)), pack(1, seed), 0, 0, 0, 0, 0, 0, -9, clamp(T.forestAt(x, z) * 1.15), 0], o);
        kind.push(id);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    const c = { x: x0 + S / 2, z: z0 + S / 2, y0, y1, data: buf.slice(0, m * STRIDE), kind, n: m, seen: 0 };
    this.sun.sweep(c.data, STRIDE, 0, m);
    return c;
  }
  /** fn(plant, data, offset, distance) for everything this view may show. Grows a few missing squares per call. */
  each(view, winter, fn) {
    const { x, z } = view, R = this.reach, stamp = ++this.stamp, i0 = Math.floor((x - R) / S), i1 = Math.floor((x + R) / S), j0 = Math.floor((z - R) / S),
      j1 = Math.floor((z + R) / S);
    let room = this.first || Math.hypot(x - this.x, z - this.z) > 20 ? 1e9 : NEW_PER_FRAME; // after a cut there is no time to let it grow
    this.first = false;
    this.x = x;
    this.z = z;
    this.more = false;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dc = Math.hypot((i + 0.5) * S - x, (j + 0.5) * S - z);
        if (dc > R + S * 0.7) continue;
        const key = (i + 200) * 1000 + j + 200;
        let c = this.cells.get(key);
        if (!c) {
          if (room-- <= 0) {
            this.more = true;
            continue;
          }
          this.cells.set(key, (c = this._grow(i, j)));
        }
        c.seen = stamp;
        if (!c.n || !view.sees(c.x, c.y0, c.z, c.y1 - c.y0 + 1.5, S * 0.72 + 1)) continue;
        const D = c.data;
        for (let k = 0; k < c.n; k++) {
          const o = k * STRIDE, p = this.kinds[c.kind[k]];
          if (winter && BURIED[p.id]) continue;
          const d = Math.hypot(D[o] - x, D[o + 2] - z);
          if (d < p.reach[p.reach.length - 1] * 1.45 + 1 && view.sees(D[o], D[o + 1], D[o + 2], 1.5, 0.9 + d * 0.02)) fn(p, D, o, d);
        }
      }
    if (this.cells.size > 190) for (const [k, c] of this.cells) if (c.seen < stamp - 400) this.cells.delete(k);
  }
  /** The sun moves: refresh one square now and then. */
  update() {
    if (!this.cells.size) return false;
    const keys = this.keys?.length ? this.keys : (this.keys = [...this.cells.keys()]), c = this.cells.get(keys.pop());
    if (c?.n) this.sun.sweep(c.data, STRIDE, 0, c.n);
    return false;
  }
}
