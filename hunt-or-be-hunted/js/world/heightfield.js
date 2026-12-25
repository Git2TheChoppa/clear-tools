// Terrain DATA (no rendering): heights, biome maps, water levels, surface queries, sight lines.
// Pure functions of layout.js, so it also runs in Node for tests and map previews.
import { clamp, lerp, smooth, noise2, fbm2, ridged2 } from '../core/math.js';
import { WORLD, LAKE, ISLAND, RIVER_IN, RIVER_OUT, ROAD, TERRITORIES, PLACES, WALLOWS } from './layout.js';

const { half, res, cell } = WORLD;

/** Densify a control polyline with Catmull-Rom so curves are smooth. Points are [x,z,(level)]. */
export function densify(pts, step = 6) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, o = [];
      for (let d = 0; d < p1.length; d++) o[d] = 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3);
      out.push(o);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
export const riverIn = densify(RIVER_IN.pts, 5), riverOut = densify(RIVER_OUT.pts, 6), road = densify(ROAD.pts, 6);
{ // keep the creek monotonic downhill
  for (let i = 1; i < riverIn.length; i++) riverIn[i][2] = Math.max(0, Math.min(riverIn[i][2], riverIn[i - 1][2]));
}
/** Nearest point on polyline: {d, t (0..1 along), i, lvl, tx, tz}. `reach` bails out early for far points. */
export function nearLine(line, x, z, out = {}) {
  let bd = 1e9, bi = 0, bt = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], px = x - a[0], pz = z - a[1];
    const t = clamp((px * ex + pz * ez) / (ex * ex + ez * ez)), dx = px - ex * t, dz = pz - ez * t, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; bi = i; bt = t; }
  }
  const a = line[bi], b = line[bi + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  out.d = Math.sqrt(bd); out.i = bi; out.t = (bi + bt) / (line.length - 1); out.lvl = a.length > 2 ? lerp(a[2], b[2], bt) : 0; out.tx = (b[0] - a[0]) / l; out.tz = (b[1] - a[1]) / l;
  return out;
}

/** Nearest point on a line, but only for places within `reach` of it: a coarse grid knows how far away the line is and which stretch of it can be the nearest. Fills and returns out; out.d stays large elsewhere. */
function lineCache(line, reach) {
  const c = 20, n = Math.ceil((half * 2) / c) + 2, last = line.length - 1, from = new Int16Array(n * n).fill(-1), to = new Int16Array(n * n), d2 = new Float32Array(last), ex = new Float64Array(last), ez = new Float64Array(last), ll = new Float64Array(last);
  for (let i = 0; i < last; i++) { ex[i] = line[i + 1][0] - line[i][0]; ez[i] = line[i + 1][1] - line[i][1]; ll[i] = ex[i] * ex[i] + ez[i] * ez[i]; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * c - half, z = j * c - half; let best = 1e9; for (let k = 0; k < last; k++) { const px = x - line[k][0], pz = z - line[k][1], t = clamp((px * ex[k] + pz * ez[k]) / ll[k]), dx = px - ex[k] * t, dz = pz - ez[k] * t; d2[k] = dx * dx + dz * dz; if (d2[k] < best) best = d2[k]; }
    const m = Math.sqrt(best); if (m > reach + c) continue; const far = (m + c * 1.5) ** 2; let a = 0, b = last - 1; while (d2[a] > far) a++; while (d2[b] > far) b--; from[j * n + i] = a; to[j * n + i] = b; // nobody rounds to a node from more than 0.71 c away
  }
  return (x, z, out) => {
    const o = Math.round((z + half) / c) * n + Math.round((x + half) / c), a0 = from[o]; if (a0 < 0) { out.d = 1e6; return out; }
    let bd = 1e9, bi = 0, bt = 0; for (let k = a0, b = to[o]; k <= b; k++) { const p = line[k], px = x - p[0], pz = z - p[1], t = clamp((px * ex[k] + pz * ez[k]) / ll[k]), dx = px - ex[k] * t, dz = pz - ez[k] * t, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = k; bt = t; } }
    const p = line[bi], q = line[bi + 1]; out.d = Math.sqrt(bd); out.t = (bi + bt) / last; out.lvl = p.length > 2 ? lerp(p[2], q[2], bt) : 0; return out;
  };
}

const ca = Math.cos(LAKE.rot), sa = Math.sin(LAKE.rot);
const ell = (x, z, cx, cz, a, b, c, s) => { const dx = x - cx, dz = z - cz, u = (dx * c + dz * s) / a, v = (-dx * s + dz * c) / b; return (Math.sqrt(u * u + v * v) - 1) * Math.min(a, b); };
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
/** Signed distance-ish to the lake shore. Negative = in the lake. */
export function lakeSD(x, z) {
  let d = ell(x, z, LAKE.x, LAKE.z, LAKE.a, LAKE.b, ca, sa);
  d = smin(d, ell(x, z, -66, 50, 56, 40, 1, 0), 34);        // west lobe where the creek leaves
  d = smin(d, ell(x, z, 82, -20, 44, 40, 1, 0), 30);        // north-east bay where it comes in
  const wx = noise2(x * 0.011 + 7, z * 0.011) * 10;
  return d + wx + noise2(x * 0.027 + 3, z * 0.027 - 8) * 8 + noise2(x * 0.075 + 5, z * 0.075) * 2.8;
}

const wT = new Float32Array(TERRITORIES.length), tX = TERRITORIES.map((t) => t.x), tZ = TERRITORIES.map((t) => t.z);
/** Soft territory weights (sum 1) into wT, returns index of the strongest. */
function territoryWeights(x, z) {
  const wx = x + noise2(x * 0.008, z * 0.008 + 40) * 46, wz = z + noise2(x * 0.008 + 80, z * 0.008) * 46;
  let sum = 0, best = 0, bw = -1, near = 1e9, nearest = 0;
  for (let i = 0; i < wT.length; i++) { const dx = wx - tX[i], dz = wz - tZ[i], d2 = (dx * dx + dz * dz) * (i === 0 ? 1.12 * 1.12 : 1), w = Math.exp(-d2 / (2 * 78 * 78)); wT[i] = w; sum += w; if (w > bw) { bw = w; best = i; } if (d2 < near) { near = d2; nearest = i; } }
  if (sum < 1e-9) { wT.fill(0); wT[nearest] = 1; return nearest; }
  for (let i = 0; i < wT.length; i++) wT[i] /= sum;
  return best;
}

const q = (v) => Math.round(clamp(v) * 255);

/** The ground at height h, cut down to a river's bed and banks. */
const carve = (h, r, w, x, z) => r.d < w ? Math.min(h, r.lvl - 1.15 * (1 - (r.d / w) ** 2) + 0.1 * noise2(x * 0.3, z * 0.3)) : lerp(r.lvl + 0.1 + (r.d - w) * 0.16, Math.max(h, r.lvl + 0.3), smooth(w, 46, r.d));

export function buildHeightfield() {
  const N = res, n2 = N * N;
  const H = new Float32Array(n2), terr = new Uint8Array(n2);
  const A = new Uint8Array(n2 * 4), B = new Uint8Array(n2 * 4);   // A = forest, deciduous, grass, rock | B = wet, road, burn, sand
  const lk = new Float32Array(n2), W = new Float32Array(n2).fill(-Infinity), rI = {}, rO = {}, rR = {};
  const nIn = lineCache(riverIn, 48), nOut = lineCache(riverOut, 48), nRoad = lineCache(road, 20);
  const bio = new Float32Array(n2 * 6), F = TERRITORIES.map((t) => t.forest), D = TERRITORIES.map((t) => t.decid), S = TERRITORIES.map((t) => t.grass); // what the last pass wants to know about the territories: forest, birches, grass, ridge, burn, bog
  // --- pass 1: natural heights ---
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell - half, z = j * cell - half, k = j * N + i;
    terr[k] = territoryWeights(x, z); { let f = 0, d = 0, g = 0; for (let t = 0; t < wT.length; t++) { f += wT[t] * F[t]; d += wT[t] * D[t]; g += wT[t] * S[t]; } const o = k * 6; bio[o] = f; bio[o + 1] = d; bio[o + 2] = g; bio[o + 3] = wT[4]; bio[o + 4] = wT[5]; bio[o + 5] = wT[6]; }
    const L = lakeSD(x, z); lk[k] = L;
    const out = Math.max(0, L);
    const amp = 9.5 * wT[0] * 0.55 + 2.4 * wT[1] + 7 * wT[2] + 10 * wT[3] + 17 * wT[4] + 13 * wT[5] + 0.9 * wT[6] + 5 * wT[7];
    const base = 7 * wT[0] + 7 * wT[1] + 8.5 * wT[2] + 15 * wT[3] + 34 * wT[4] + 18 * wT[5] + 0.55 * wT[6] + 6.5 * wT[7];
    const near = smooth(0, 95, out);
    let h = lerp(0.35 + out * 0.055, base, near) + fbm2(x * 0.0085, z * 0.0085, 5) * amp * lerp(0.16, 1, smooth(4, 120, out));
    // ridge: a broken spine with ledges
    if (wT[4] > 0.02) {
      const s = ((x + 292) * 0.72 - (z + 292) * 0.69);               // across the spine
      const r = Math.exp(-(s * s) / (2 * 62 * 62)) * (0.55 + 0.6 * ridged2(x * 0.011, z * 0.011, 4));
      let rh = r * 40 * wT[4];
      const step = 6.5, f = rh / step, fl = Math.floor(f); rh = lerp(rh, (fl + smooth(0.45, 0.95, f - fl)) * step, 0.72);
      h += rh;
    }
    // bog: hummocks that dip under the water line and make pools
    if (wT[6] > 0.05) h = lerp(h, 0.34 + noise2(x * 0.05, z * 0.05) * 0.75 + noise2(x * 0.16, z * 0.16) * 0.3, smooth(0.35, 0.8, wT[6]));
    if (h < 0.55 && wT[6] < 0.35 && L > 2) h = 0.55 + (h - 0.55) * 0.12;   // no accidental puddles elsewhere
    // lake bowl with a wadeable shelf
    if (L < 14) {
      const inn = Math.max(0, -L);
      const bowl = -(1.15 * smooth(0, 9, inn) + (LAKE.depth - 1.15) * smooth(12, 58, inn)) + 0.12 * noise2(x * 0.12, z * 0.12);
      const shore = 0.06 + out * 0.095;
      h = L < 0 ? bowl : lerp(shore, h, smooth(2, 14, L));
    }
    if (Math.abs(x - ISLAND.x) < ISLAND.r * 3 && Math.abs(z - ISLAND.z) < ISLAND.r * 3) { const d = Math.hypot(x - ISLAND.x, z - ISLAND.z) + noise2(x * 0.1, z * 0.1) * 2.5; if (d < ISLAND.r * 1.9) h = Math.max(h, ISLAND.h * (1 - smooth(ISLAND.r * 0.35, ISLAND.r * 1.25, d)) * 1.0 - smooth(ISLAND.r, ISLAND.r * 1.9, d) * 6.5 + 0.0); }
    // rim: the valley walls. You cannot leave.
    const rad = Math.hypot(x, z), e = Math.max(rad - 448, Math.max(Math.abs(x), Math.abs(z)) - 452);
    if (e > 0) { const c = e / 72; h += (1 - Math.exp(-Math.pow(c, 1.5) * 0.62)) * (96 + 46 * ridged2(x * 0.009, z * 0.009, 4)) + c * 6; }
    H[k] = h;
  }
  const at = (x, z) => { const fx = clamp((x + half) / cell, 0, N - 1.001), fz = clamp((z + half) / cell, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v; };
  // --- pass 2: flat pads, creek, road ---
  const pads = Object.values(PLACES).filter((p) => p.flat > 0).map((p) => ({ ...p, h: Math.max(1.6, at(p.x, p.z)) }));
  const prof = road.map((p) => at(p[0], p[1])); for (let s = 0; s < 14; s++) { const c = prof.slice(); for (let i = 1; i < prof.length - 1; i++) prof[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4; }
  for (let i = 0; i < prof.length; i++) prof[i] = Math.max(prof[i], 1.35);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell - half, z = j * cell - half, k = j * N + i; let h = H[k];
    for (const p of pads) { const dx = x - p.x, dz = z - p.z, r = p.flat * 1.9; if (dx * dx + dz * dz >= r * r) continue; const d = Math.hypot(dx, dz); h = lerp(p.h, h, smooth(p.flat * 0.75, p.flat * 1.9, d)); }
    nRoad(x, z, rR);
    if (rR.d < 15) { const f = rR.t * (road.length - 1), a = f | 0, rh = lerp(prof[a], prof[Math.min(a + 1, prof.length - 1)], f - a) - (Math.abs(rR.d - 1.05) < 0.55 ? 0.05 : 0); h = lerp(rh, h, smooth(ROAD.w + 0.4, 15, rR.d)); }
    nIn(x, z, rI); nOut(x, z, rO);
    if (lk[k] > -4) { if (rI.d <= 46) h = carve(h, rI, RIVER_IN.w, x, z); if (rO.d <= 46) h = carve(h, rO, RIVER_OUT.w, x, z); }
    H[k] = h; W[k] = rI.d < RIVER_IN.w + 1.6 && rI.lvl > 0.02 ? rI.lvl - 0.12 : h < 0 ? 0 : -Infinity;
  }
  // --- pass 3: slope and biome maps ---
  const places = Object.values(PLACES);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell - half, z = j * cell - half, k = j * N + i, h = H[k];
    const hx = H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)], hz = H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i];
    const slope = Math.sqrt(hx * hx + hz * hz) / (2 * cell);
    const b = k * 6, ridge = bio[b + 3]; let forest = bio[b], dec = bio[b + 1], grass = bio[b + 2];
    const patch = fbm2(x * 0.02 + 9, z * 0.02, 3), fine = noise2(x * 0.075, z * 0.075);
    forest = clamp(forest * 1.18 + patch * 0.42 + fine * 0.14 - 0.06); dec = clamp(dec + fbm2(x * 0.013 - 30, z * 0.013, 3) * 0.55);
    let rock = smooth(0.62, 1.15, slope) + ridge * smooth(0.2, 0.7, ridged2(x * 0.03, z * 0.03, 3) - 0.35 + slope * 0.5) * 0.8; rock = clamp(rock);
    nIn(x, z, rI); nOut(x, z, rO); nRoad(x, z, rR);
    const L = lk[k], rd = Math.min(rI.d - RIVER_IN.w, rO.d - RIVER_OUT.w);
    let wet = Math.max(1 - smooth(0, 7, Math.max(L, 0)), 1 - smooth(0, 4.5, Math.max(0, rd)), smooth(0.25, 0.75, bio[b + 5]) * (1 - smooth(0.2, 0.9, h)));
    let mud = 0; for (const w of WALLOWS) { const dx = x - w.x, dz = z - w.z, r = w.r * 1.7; if (dx * dx + dz * dz >= r * r) continue; const d = Math.hypot(dx, dz); wet = Math.max(wet, 1 - smooth(w.r * 0.7, r, d)); mud = Math.max(mud, 1 - smooth(w.r, r, d)); }
    const roadW = 1 - smooth(ROAD.w - 0.4, ROAD.w + 1.3, rR.d);
    const sand = (1 - smooth(1, 8, Math.abs(L + 1))) * smooth(-0.15, 0.5, noise2(x * 0.018 + 3, z * 0.018 + 8));
    let clear = 1; for (const p of places) { const dx = x - p.x, dz = z - p.z, r = p.r * 1.25; if (dx * dx + dz * dz < r * r) clear = Math.min(clear, smooth(p.r * 0.8, r, Math.hypot(dx, dz))); }
    clear = Math.min(clear, smooth(3.5, 8, rR.d), smooth(1, 6, rd), smooth(1.5, 7, L), smooth(0.05, 0.5, h));
    clear = Math.min(clear, 1 - mud);
    forest *= clear * (1 - rock * 0.7); grass = clamp(grass + patch * 0.3) * (1 - roadW) * (1 - rock * 0.85) * (1 - forest * 0.35) * (h > 0.02 ? 1 : 0);
    const o = k * 4;
    A[o] = q(forest); A[o + 1] = q(dec); A[o + 2] = q(grass); A[o + 3] = q(rock);
    B[o] = q(wet); B[o + 1] = q(roadW); B[o + 2] = q(smooth(0.3, 0.75, bio[b + 4])); B[o + 3] = q(sand);
  }
  return makeAPI(H, A, B, terr, W);
}

const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function makeAPI(H, A, B, terr, W) {
  const N = res;
  const api = {
    N, cell, half, heights: H, mapA: A, mapB: B, territories: terr, waterLevel: 0,
    /** Smooth (Catmull-Rom) ground height. Safe anywhere; clamps outside the map. */
    heightAt(x, z) {
      const fx = clamp((x + half) / cell, 1, N - 2.001), fz = clamp((z + half) / cell, 1, N - 2.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, b = j * N + i, a = b - N, c = b + N, d = c + N;
      return cr(cr(H[a - 1], H[a], H[a + 1], H[a + 2], u), cr(H[b - 1], H[b], H[b + 1], H[b + 2], u), cr(H[c - 1], H[c], H[c + 1], H[c + 2], u), cr(H[d - 1], H[d], H[d + 1], H[d + 2], u), v);
    },
    /** Ground normal into out {x,y,z}. */
    normalAt(x, z, out = {}) { const e = 0.9, hx = api.heightAt(x + e, z) - api.heightAt(x - e, z), hz = api.heightAt(x, z + e) - api.heightAt(x, z - e), l = Math.hypot(hx, 2 * e, hz); out.x = -hx / l; out.y = (2 * e) / l; out.z = -hz / l; return out; },
    slopeAt(x, z) { const n = api.normalAt(x, z, api._n); return Math.sqrt(1 - n.y * n.y) / Math.max(0.05, n.y); }, _n: {},
    _map(M, c, x, z) { const i = clamp(Math.round((x + half) / cell), 0, N - 1), j = clamp(Math.round((z + half) / cell), 0, N - 1); return M[(j * N + i) * 4 + c] / 255; },
    forestAt: (x, z) => api._map(A, 0, x, z), decidAt: (x, z) => api._map(A, 1, x, z), grassAt: (x, z) => api._map(A, 2, x, z), rockAt: (x, z) => api._map(A, 3, x, z),
    wetAt: (x, z) => api._map(B, 0, x, z), roadAt: (x, z) => api._map(B, 1, x, z), burnAt: (x, z) => api._map(B, 2, x, z), sandAt: (x, z) => api._map(B, 3, x, z),
    territoryAt(x, z) { const i = clamp(Math.round((x + half) / cell), 0, N - 1), j = clamp(Math.round((z + half) / cell), 0, N - 1); return terr[j * N + i]; },
    /** Water surface height here (0 for lake, outlet and bog; creek level on the inlet), or -Infinity if dry land. */
    waterHeightAt(x, z) {
      const i = clamp(Math.round((x + half) / cell), 0, N - 1), j = clamp(Math.round((z + half) / cell), 0, N - 1), w = W[j * N + i];
      if (w > 0) return w > api.heightAt(x, z) ? w : -Infinity;
      return api.heightAt(x, z) < 0 ? 0 : -Infinity;
    }, _r: {},
    waterDepthAt(x, z) { const w = api.waterHeightAt(x, z); return w === -Infinity ? 0 : Math.max(0, w - api.heightAt(x, z)); },
    /** Creek current as {x,z} in m/s. */
    flowAt(x, z, out = { x: 0, z: 0 }) { if (api.waterDepthAt(x, z) <= 0) { out.x = out.z = 0; return out; } out.x = out.z = 0; const a = nearLine(riverIn, x, z, api._r); if (a.d < RIVER_IN.w) { out.x = a.tx * 1.5; out.z = a.tz * 1.5; return out; } const b = nearLine(riverOut, x, z, api._r); if (b.d < RIVER_OUT.w) { out.x = b.tx * 0.7; out.z = b.tz * 0.7; } return out; },
    /** 'water' | 'road' | 'rock' | 'mud' | 'sand' | 'snow' | 'grass' | 'forest'. Pass snow cover 0..1 for winter. */
    surfaceAt(x, z, snow = 0) {
      if (api.waterDepthAt(x, z) > 0.12) return 'water';
      if (api.roadAt(x, z) > 0.5) return snow > 0.6 ? 'snow' : 'road';
      if (api.rockAt(x, z) > 0.55) return 'rock';
      if (snow > 0.35) return 'snow';
      if (api.wetAt(x, z) > 0.55) return api.sandAt(x, z) > 0.5 ? 'sand' : 'mud';
      return api.forestAt(x, z) > 0.45 ? 'forest' : 'grass';
    },
    /** March a ray against the ground. Returns distance or -1. */
    raycast(ox, oy, oz, dx, dy, dz, max = 300) {
      let t = 0, prev = oy - api.heightAt(ox, oz); if (prev < 0) return 0;
      while (t < max) { const s = Math.max(0.6, prev * 0.45); t += s; const d = oy + dy * t - api.heightAt(ox + dx * t, oz + dz * t); if (d < 0) { let a = t - s, b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (oy + dy * m < api.heightAt(ox + dx * m, oz + dz * m)) b = m; else a = m; } return b; } prev = d; }
      return -1;
    },
    lakeSD,
    /** First dry point walking outward from the lake centre along an angle. */
    shore(angle, inland = 0) { for (let r = 10; r < 260; r += 0.5) { const x = LAKE.x + Math.cos(angle) * r, z = LAKE.z + Math.sin(angle) * r; if (r > 60 && api.heightAt(x, z) > 0.05) return { x: x + Math.cos(angle) * inland, z: z + Math.sin(angle) * inland }; } return { x: LAKE.x, z: LAKE.z }; },
  };
  return api;
}
