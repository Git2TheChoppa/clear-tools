// Finding the way. A coarse cost grid over the whole valley for long walks (round the lake, over the bridge), and a fan of
// feelers for the next few steps (round the tree).
import { wrapPi, dist2, fwdX, fwdZ } from '../../core/math.js';

const CELL = 8, N = 130, HALF = (N * CELL) / 2;
const TOO_DEEP = 1.15;                                   // metres of water at which people turn back
const PATIENCE = 2400, EAGER = 1.35;                      // cells a search may look at before it settles for "most of the way there"; how strongly it is drawn to the goal
const FAN = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3];

export function createNav(G) {
  const T = G.terrain, near = [];
  const cost = new Float32Array(N * N);                  // 0 = nobody walks here
  const col = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL))), mid = (i) => (i + 0.5) * CELL - HALF;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = mid(i), z = mid(j); if (Math.hypot(x, z) > 452) continue;
    const depth = T.waterDepthAt(x, z), slope = T.slopeAt(x, z); if (depth > TOO_DEEP || slope > 1.5) continue;
    cost[j * N + i] = 1 + depth * 9 + Math.max(0, slope - 0.3) * 5 + T.forestAt(x, z) * 0.5 - T.roadAt(x, z) * 0.35;
  }

  // ---- A* over the grid ----
  const best = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Int32Array(N * N); let stamp = 0;
  const heap = [], keys = [];
  const push = (k, f) => { let i = heap.length; heap.push(k); keys.push(f); while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= f) break; heap[i] = heap[p]; keys[i] = keys[p]; i = p; } heap[i] = k; keys[i] = f; };
  const pop = () => { const top = heap[0], k = heap.pop(), f = keys.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && keys[c + 1] < keys[c]) c++; if (keys[c] >= f) break; heap[i] = heap[c]; keys[i] = keys[c]; i = c; } heap[i] = k; keys[i] = f; } return top; };
  /** Closest walkable cell to a point, looking outward a few rings. -1 if there is none. */
  function footing(x, z) {
    const ci = col(x), cj = col(z); if (cost[cj * N + ci]) return cj * N + ci;
    for (let r = 1; r < 7; r++) { let b = -1, bd = 1e9; for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || j < 0 || i >= N || j >= N || !cost[j * N + i]) continue; const d = dist2(mid(i), mid(j), x, z); if (d < bd) { bd = d; b = j * N + i; } } if (b >= 0) return b; }
    return -1;
  }
  /** True if you can simply walk straight there. */
  function open(ax, az, bx, bz) { const d = dist2(ax, az, bx, bz), n = Math.ceil(d / 5); for (let i = 1; i < n; i++) { const t = i / n, c = cost[col(az + (bz - az) * t) * N + col(ax + (bx - ax) * t)]; if (!c || c > 6) return false; } return true; }
  /** Corner points of a route, or of the most promising part of one when it is long or impossible. */
  function route(ax, az, bx, bz) {
    const s = footing(ax, az), e = footing(bx, bz); if (s < 0 || e < 0) return null; if (s === e) return [{ x: bx, z: bz }];
    stamp++; heap.length = keys.length = 0; best[s] = 0; seen[s] = stamp; from[s] = -1; const ei = e % N, ej = (e / N) | 0; let end = s, least = 1e9;
    const guess = (k) => { const dx = Math.abs((k % N) - ei), dz = Math.abs(((k / N) | 0) - ej); return (Math.max(dx, dz) + 0.41 * Math.min(dx, dz)) * EAGER; };
    push(s, guess(s));
    for (let looks = 0; heap.length && looks < PATIENCE; looks++) {
      const k = pop(), left = guess(k); if (left < least) { least = left; end = k; } if (k === e) break; const i = k % N, j = (k / N) | 0, g = best[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a, c = cost[q]; if (!c) continue;
        if (di && dj && (!cost[j * N + a] || !cost[b * N + i])) continue;               // no squeezing through corners
        const ng = g + c * (di && dj ? 1.414 : 1); if (seen[q] === stamp && best[q] <= ng) continue; seen[q] = stamp; best[q] = ng; from[q] = k; push(q, ng + guess(q));
      }
    }
    const pts = []; for (let k = end; k >= 0; k = from[k]) pts.push({ x: mid(k % N), z: mid((k / N) | 0) }); pts.reverse(); if (end === e && open(pts[pts.length - 1].x, pts[pts.length - 1].z, bx, bz)) pts[pts.length - 1] = { x: bx, z: bz };
    const out = []; let x = ax, z = az, i = 0; while (i < pts.length) { let far = i; for (let q = i + 1; q < pts.length && q < i + 24; q++) if (open(x, z, pts[q].x, pts[q].z)) far = q; out.push(pts[far]); x = pts[far].x; z = pts[far].z; i = far + 1; }
    return out;
  }

  // ---- feelers ----
  const solid = (x, z, r) => { near.length = 0; G.colliders.query(x, z, r, near); for (const it of near) if (!it.soft) return true; return false; };
  /** A heading close to `want` that does not walk into a trunk, a truck or the lake. `side` is the way this person prefers to pass things. */
  function steer(x, z, want, now, speed, side, r) {
    let out = want, low = 1e9; const reach = Math.max(1.4, Math.min(3.4, speed * 0.8));
    for (const f of FAN) {
      const y = want + f * side; let c = Math.abs(f) + 0.22 * Math.abs(wrapPi(y - now)); if (c >= low) continue; const fx = fwdX(y), fz = fwdZ(y);
      if (solid(x + fx * 0.75, z + fz * 0.75, r + 0.12)) c += 3.4; else if (solid(x + fx * reach, z + fz * reach, r + 0.2)) c += 1.3;
      const d = T.waterDepthAt(x + fx * (reach + 1), z + fz * (reach + 1)); if (d > 0.9) c += 3; else if (d > 0.35) c += 0.7;
      if (c < low) { low = c; out = y; }
    }
    return out;
  }
  /** Dry, level, unoccupied ground near a point, or the point itself if nothing better turns up. */
  function spot(x, z, r = 6, tries = 14) {
    for (let i = 0; i < tries; i++) { const a = G.rng.range(0, 6.283), d = Math.sqrt(i / tries) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (cost[col(pz) * N + col(px)] && T.waterDepthAt(px, pz) < 0.05 && T.slopeAt(px, pz) < 0.7 && !solid(px, pz, 0.7)) return { x: px, z: pz }; }
    return { x, z };
  }
  /** Look outward in rings for a point that satisfies ok(x, z). */
  const ring = (x, z, max, ok) => { for (let r = 3; r < max; r += 3) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz)) return { x: px, z: pz }; } return null; };
  /** Where to climb out of the lake. */
  const dry = (x, z) => ring(x, z, 160, (px, pz) => T.waterDepthAt(px, pz) < 0.3 && cost[col(pz) * N + col(px)] > 0) || { x: 0, z: -110 };
  /** A dry place to stand with water in front of it: {x, z, wx, wz}. */
  function shore(x, z) { const w = ring(x, z, 34, (px, pz) => T.waterDepthAt(px, pz) > 0.5); if (!w) return null; const l = dist2(x, z, w.x, w.z) || 1; for (let d = 1; d < 14; d++) { const px = w.x + ((x - w.x) / l) * d, pz = w.z + ((z - w.z) / l) * d; if (T.waterDepthAt(px, pz) < 0.05) return { x: px, z: pz, wx: w.x, wz: w.z }; } return null; }
  return { open, route, steer, solid, spot, dry, shore };
}
