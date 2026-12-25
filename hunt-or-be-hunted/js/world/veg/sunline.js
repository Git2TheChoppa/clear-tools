// How far up a plant the direct sun gets through the forest around it. The real shadow map only covers the ground near the camera, and hill shadows
// come from the ground module's map; this fills in what is left, so distant woods stay as dark inside as the ones you stand in.
import { clamp } from '../../core/math.js';

const STEPS = [5, 10, 17, 26, 38, 54, 76, 106], CROWN = 12.5;
export class Sunline {
  constructor(G) {
    this.G = G;
    this.sets = [];
    this.cursor = 0;
    this.dir = [0, 0, 0];
    this.todo = 0;
    this.total = 0;
  }
  /** Keep [o + 13] of every item (the height the shade reaches) up to date in an interleaved array of `stride` floats per item. dirty(from, to) is told what changed. */
  watch(data, stride, count, dirty) {
    this.sets.push({ data, stride, count, dirty });
    this.total += count;
    this.todo = this.total;
  }
  /** Refresh up to n items. Starts a new sweep whenever the sun has moved by half a degree. */
  update(n) {
    const L = this.G.u.uSunDir.value, d = this.dir;
    if (L[0] * d[0] + L[1] * d[1] + L[2] * d[2] < 0.99996) {
      d[0] = L[0];
      d[1] = L[1];
      d[2] = L[2];
      this.todo = this.total;
    }
    n = Math.min(n, this.todo);
    this.todo -= n;
    while (n > 0) {
      let at = this.cursor, s = null;
      for (s of this.sets) {
        if (at < s.count) break;
        at -= s.count;
      }
      const m = Math.min(n, s.count - at);
      this.sweep(s.data, s.stride, at, at + m);
      s.dirty(at, at + m);
      n -= m;
      this.cursor = (this.cursor + m) % this.total;
    }
  }
  /** Work out items a..b of any such array now. */
  sweep(data, stride, a, b) {
    const T = this.G.terrain, H = T.heights, A = T.mapA, N = T.N, h = T.half, c = 1 / T.cell, L = this.dir, k = 1 / Math.max(0.05, Math.hypot(L[0], L[2])),
      dx = L[0] * k, dz = L[2] * k, rise = L[1] * k;
    for (let i = a; i < b; i++) {
      const o = i * stride, x = data[o], y = data[o + 1], z = data[o + 2];
      let top = -9;
      for (const D of STEPS) {
        const q = clamp(Math.round((z + dz * D + h) * c), 0, N - 1) * N + clamp(Math.round((x + dx * D + h) * c), 0, N - 1), f = A[q * 4] / 255;
        if (f > 0.22) {
          const w = H[q] - y - D * rise + CROWN * Math.min(1, (f - 0.12) * 1.9);
          if (w > top) top = w;
        }
      }
      data[o + 13] = top;
    }
  }
}
