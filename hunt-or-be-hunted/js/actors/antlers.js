// Moose antlers, grown from a few numbers.
// Frame: origin at the pedicle (where the antler meets the skull), +Y up, -Z forward, side +1 = the animal's right (+X outward), -1 = left.
//
// An antler is two "hands": the main beam, which flattens into the palm, and the smaller brow palm that branches forward off the beam.
// A hand is one closed tube whose cross-section flattens, fans out and finally splits into fingers, one per point, so every tine grows
// smoothly out of the palm. Hands are laid out flat, as seen from above, in units of the antler's reach, then lifted onto a cupped surface.
import * as THREE from 'three';
import { RNG, clamp, lerp, smooth, noise2 } from '../core/math.js';
import { noiseTexture } from '../render/noisetex.js';

const { PI, cos, sin, sqrt, hypot, max, min } = Math, DEG = PI / 180;

/** Reach of one antler sideways from its pedicle, in metres. size 0.06 spring nub, 0.35 spike, 1 prime bull, 1.5 legend. */
export const antlerReach = (size) => 0.74 * max(size, 0) ** 0.9;

/** Piecewise-linear lookup in evenly spaced values. */
const table = (v, t) => { const x = clamp(t) * (v.length - 1), i = min(v.length - 2, x | 0); return lerp(v[i], v[i + 1], x - i); };

// Shape of the rim, from the frontmost tine to the rearmost. Angles in degrees: 0 = outward, -90 = forward, 90 = back.
const MAIN = { at: [-62, -37, -13, 10, 34], rim: [0.3, 0.43, 0.55, 0.62, 0.6], aim: [-80, -56, -30, -6, 24], len: [0.25, 0.28, 0.25, 0.22, 0.2] };
const BROW = { at: [-112, -88, -62], rim: [0.25, 0.29, 0.25], aim: [-108, -84, -50], len: [0.24, 0.29, 0.22] };

/** All decisions about one antler. Lengths are in units of the reach R unless the name ends in M (metres). */
function plan({ size = 1, points = 12, seed = 1, velvet = 0, side = 1 }) {
  const r = new RNG(Math.round(seed * 7919) + (side > 0 ? 3 : 5)), R = antlerReach(size), web = smooth(0.25, 0.8, size), fat = 1 + 0.45 * velvet, nub = size < 0.16;
  const beamM = (0.019 + 0.017 * size) * fat, beam = beamM / R, palmM = lerp(beamM * 0.95, (0.0055 + 0.0035 * min(size, 1.3)) * fat, smooth(0.12, 0.34, size));
  const odd = points & 1 && (seed & 1 ? 1 : -1) === side ? 1 : 0, n = clamp((points >> 1) + odd, 1, nub ? 1 : size < 0.3 ? 2 : 15);
  const brows = n < 2 ? 0 : n < 5 ? 1 : n < 7 ? 2 : n < 10 ? 3 : n < 13 ? 4 : 5;
  const hand = (shape, count, root, dir, spread) => {
    const fingers = [], notches = [], lean = r.range(-5, 5), grow = r.range(0.95, 1.07), pad = count < 4 ? 0.36 / count : 0;
    const polar = (t, k) => { const a = (table(shape.at, t) + lean) * DEG, d = table(shape.rim, t) * lerp(0.5, 1, web) * grow * k; return [root[0] + cos(a) * d, root[1] + sin(a) * d]; };
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? spread : lerp(pad, 1 - pad * 0.6, i / (count - 1)) + (i && i < count - 1 ? r.range(-0.16, 0.16) / count : 0);
      const stub = size > 0.5 && r.chance(0.07), crowd = 1 - 0.022 * max(0, count - 4);
      const len = (table(shape.len, t) * grow * r.range(0.78, 1.2) * crowd + table(shape.rim, t) * (1 - lerp(0.5, 1, web))) * (1 - 0.28 * velvet) * (stub ? 0.4 : 1) + (nub ? 0.3 : 0);
      const w = ((0.0125 + 0.0075 * min(size, 1.2)) * fat * r.range(0.88, 1.14) * (1 - 0.03 * max(0, count - 5)) * (count === 1 && size > 0.3 ? 1.25 : 1)) / R;
      fingers.push({ t, at: polar(t, 1.02), aim: (table(shape.aim, t) + lean + r.range(-6, 6)) * DEG, len, bend: r.range(-0.35, 0.5) * (t < 0.6 ? 1 : -0.6), w: nub ? beam * 1.05 : w, tipM: stub ? 0.009 : lerp(nub ? 0.012 : 0.0034, nub ? beamM * 1.05 : 0.0155, velvet), curl: r.range(0.1, 0.42), stub });
    }
    for (let i = 0; i + 1 < count; i++) notches.push(polar((fingers[i].t + fingers[i + 1].t) / 2, lerp(0.3, r.range(0.84, 0.95), web)));
    return { fingers, notches, root, dir };
  };
  const main = hand(MAIN, n - brows, [max(0.17, beam * 0.6), 0], 0, 0.66), brow = brows ? hand(BROW, brows, [max(0.1, beam * 0.75), 0], -80 * DEG, 0.45) : null;
  // The cup: the beam leaves almost level, the outer edge and the back of the palm rise, the brow tines curl up. Nubs stand up straight.
  const rise = lerp(1.1, 0.15, smooth(0.08, 0.5, size)), cup = r.range(0.32, 0.4), tilt = r.range(0.08, 0.16);
  const lift = (x, z) => { const o = max(0, x - 0.1), f = min(0, z); return rise * x + cup * o * o + z * (tilt + 0.3 * o) + 0.5 * f * f + 0.18 * max(0, z) ** 2; };
  return { R, n, size, velvet, web, beam, beamM, palmM, main, brow, lift, side, seed };
}

/** Growing vertex list. put() takes a point of the flat plan plus a height above the sheet in metres, and lifts it into 3D. */
class Sheet {
  constructor(p, verts, tris) { this.p = p; this.n = 0; this.pos = new Float32Array(verts * 3); this.uv = new Float32Array(verts * 2); this.col = new Float32Array(verts * 3); this.ext = new Float32Array(verts * 4); this.idx = new Uint32Array(tris * 3); this.t = 0; this.soft = new Float32Array(verts); }
  put(x, z, h, up = 0) {
    const { lift, R, side } = this.p, e = 0.004, y = lift(x, z), dx = (lift(x + e, z) - y) / e, dz = (lift(x, z + e) - y) / e, l = 1 / sqrt(dx * dx + dz * dz + 1), i = this.n * 3;
    this.pos[i] = (x * R - dx * l * h) * side; this.pos[i + 1] = y * R + l * h + up; this.pos[i + 2] = z * R - dz * l * h; return this.n++;
  }
  /** Quad with corners in ring order; flipped for the left antler so both face outwards. */
  quad(a, b, c, d) { const I = this.idx; let t = this.t; if (this.p.side > 0) { I[t++] = a; I[t++] = b; I[t++] = c; I[t++] = a; I[t++] = c; I[t++] = d; } else { I[t++] = a; I[t++] = c; I[t++] = b; I[t++] = a; I[t++] = d; I[t++] = c; } this.t = t; }
  /** Let the skin settle where the tines leave the palm, because two surfaces meet there that were laid out separately. */
  settle(rounds) {
    const { pos, idx, soft, n, t } = this, sum = new Float32Array(n * 3), count = new Uint16Array(n);
    for (let r = 0; r < rounds; r++) {
      sum.fill(0); count.fill(0); for (let q = 0; q < t; q++) { const i = idx[q]; if (!soft[i]) continue; const j = idx[q % 3 === 2 ? q - 2 : q + 1] * 3; sum[i * 3] += pos[j]; sum[i * 3 + 1] += pos[j + 1]; sum[i * 3 + 2] += pos[j + 2]; count[i]++; }
      for (let i = 0; i < n; i++) if (count[i]) { const f = 0.6 * soft[i], k = f / count[i]; for (let a = i * 3; a < i * 3 + 3; a++) pos[a] = pos[a] * (1 - f) + sum[a] * k; }
    }
  }
}

const PALE = [0.56, 0.42, 0.265], TAN = [0.3, 0.19, 0.1], BROWN = [0.13, 0.072, 0.034], BASE = [0.05, 0.036, 0.018], FUZZ = [0.085, 0.058, 0.04], FUZZ_TIP = [0.15, 0.112, 0.082];
/** worn 0 (dark, sheltered) .. 1 (polished tip), along = metres from the burr, ao = baked occlusion. */
function paint(s, i, worn, along, ao, stainy) {
  const { velvet, R } = s.p, dark = smooth(0.16 * R, 0.01, along), k = i * 3, w = clamp(worn), b = clamp(stainy);
  for (let c = 0; c < 3; c++) { let v = lerp(lerp(TAN[c], BROWN[c], b), PALE[c], w); v = lerp(v, BASE[c], dark * 0.85); s.col[k + c] = lerp(v, lerp(FUZZ[c], FUZZ_TIP[c], w), velvet > 0.75 ? 1 : velvet < 0.25 ? 0 : (velvet - 0.25) * 2); }
  const e = i * 4; s.ext[e] = w; s.ext[e + 1] = dark; s.ext[e + 2] = velvet; s.ext[e + 3] = ao;
}

/** rows: q.k columns per finger, q.beam rows along the beam, q.palm across the palm, q.tine along each tine, q.cap of those rounding the tip. */
function growHand(s, H, q, isMain) {
  const { R, beam, beamM, palmM, velvet } = s.p, { fingers, notches, root, dir } = H, n = fingers.length, k = q.k, C = n * k + 1, seed = s.p.seed * 3.7 + s.p.side * 11 + (isMain ? 0 : 40);
  const D = [cos(dir), sin(dir)], X = [-D[1], D[0]];                                   // along the stem, across it (towards the rear edge)
  const rootA = isMain ? beam * 1.2 : beam * 0.95, rootH = beamM * (isMain ? 0.9 : 0.72);
  // Key lines run from the root to the rim: front edge, finger, notch, finger, ... rear edge. Columns are interpolated between them.
  const keys = [], bulge = smooth(0.12, 0.4, s.p.size); const side = (f, sg, k) => { const k2 = lerp(1, k, bulge); const a = f.aim + (sg * PI) / 2; return [f.at[0] + cos(a) * f.w * k2, f.at[1] + sin(a) * f.w * k2]; };
  const line = (end, aim, a0, k1, k2) => { const d = hypot(end[0] - root[0], end[1] - root[1]); return [cos(a0) * d * k1, sin(a0) * d * k1, end[0] - cos(aim) * d * k2, end[1] - sin(aim) * d * k2, end[0], end[1]]; };
  for (let i = 0; i < n; i++) {
    const f = fingers[i], g = fingers[i + 1], heading = Math.atan2(f.at[1] - root[1], f.at[0] - root[0]), a0 = lerp(dir, heading, 0.45);
    if (i === 0) keys.push(line(side(f, -1, 1.5), f.aim, isMain ? a0 : dir - 0.45, 0.4, 0.3));
    keys.push(line(f.at, lerp(heading, f.aim, 0.75), a0, 0.4, 0.34));
    if (g) { const nt = notches[i], h = Math.atan2(nt[1] - root[1], nt[0] - root[0]); keys.push(line(nt, h, lerp(dir, h, 0.45), 0.4, 0.34)); }
    else keys.push(line(side(f, 1, isMain ? 2.1 : 1.6), f.aim + (isMain ? -0.25 : 0), isMain ? 0.75 : dir + 0.7, 0.45, 0.3));
  }
  const first = s.n, ring = 2 * C, P = new Float32Array(C * 2), len = new Float32Array(C), W = 0.45 * R, last = new Float32Array(C * 3);
  const phi = (c) => (PI * (c + 0.5)) / C, uAt = (c) => (c / (C - 1 || 1) - 0.5) * W + (isMain ? 0 : 0.31);
  let soft = 0;
  /** Emit top and bottom vertices for a whole ring from the flat positions in P. */
  const emit = (height, worn, stain, ao, knob) => {
    const at = s.n; for (let b = 0; b < 2; b++) for (let c = 0; c < C; c++) {
      const h = height(c) * (b ? -1 : 1) * (knob ? knob(c, b) : 1), i = s.put(P[c * 2], P[c * 2 + 1], h);
      if (!b) { const y = s.p.lift(P[c * 2], P[c * 2 + 1]) * R; if (at > first) len[c] += hypot(P[c * 2] * R - last[c * 3], y - last[c * 3 + 1], P[c * 2 + 1] * R - last[c * 3 + 2]); last[c * 3] = P[c * 2] * R; last[c * 3 + 1] = y; last[c * 3 + 2] = P[c * 2 + 1] * R; }
      s.soft[i] = soft; s.uv[i * 2] = uAt(c); s.uv[i * 2 + 1] = len[c] + (isMain ? 0 : root[0] * R); paint(s, i, worn(c), s.uv[i * 2 + 1], ao(c), stain(c, b));
    }
  };
  let rows = 0;
  if (isMain) for (let i = 0; i < q.beam; i++) {
    // Beam: up through the skin, the knobbly burr, then a slightly waisted shaft.
    const f = i / q.beam, x = lerp(-0.014 / R, root[0], f * f * 0.35 + f * 0.65), m = x * R, burr = Math.exp(-(((m - 0.013) / 0.0085) ** 2)) * (velvet > 0.5 ? 0.12 : 0.34), rad = beam * (1 + burr - 0.1 * sin(PI * clamp(f)));
    for (let c = 0; c < C; c++) { const a = phi(c), kn = 1 + burr * 0.55 * noise2(c * 1.9 + seed, i * 2.3); P[c * 2] = x + burr * beam * 0.25 * noise2(c * 2.7, seed); P[c * 2 + 1] = -cos(a) * lerp(rad, rootA, smooth(0.6, 1, f)) * kn; }
    emit((c) => sin(phi(c)) * lerp(rad * R, rootH, smooth(0.6, 1, f)), () => 0, (c, b) => 0.55 + 0.4 * noise2(c * 0.7 + b * 9, m * 30 + seed), () => 0.62 + 0.38 * smooth(0, 0.07, m), burr > 0.05 ? (c, b) => 1 + burr * 0.55 * noise2(c * 1.9 + 31 * b + seed, i * 2.3) : null); rows++;
  }
  const rimH = new Float32Array(C); const col = (c, t, out) => {
    const u = (c / k) * 2, i = min(keys.length - 2, u | 0), f = u - i, A = keys[i], B = keys[i + 1], g = (j) => lerp(A[j], B[j], f), a = -cos(phi(c)) * rootA, x0 = root[0] + X[0] * a, z0 = root[1] + X[1] * a, m = 1 - t;
    const b0 = m * m * m, b1 = 3 * m * m * t, b2 = 3 * m * t * t, b3 = t * t * t; out[0] = b0 * x0 + b1 * (x0 + g(0)) + b2 * g(2) + b3 * g(4); out[1] = b0 * z0 + b1 * (z0 + g(1)) + b2 * g(3) + b3 * g(5);
  };
  const o = [0, 0], edgeR = palmM * 1.9, rib = (c) => sin(PI * ((c / k) % 1)) * fingers[min(n - 1, (c / k) | 0)].w * R * 0.78;
  for (let r = 0; r <= q.palm; r++) {
    const t = r === q.palm ? 1 : r / (q.palm - 0.45) * (1 - 0.02), flat = smooth(0, 0.5, t), end = smooth(0.8, 1, t), swell = 0.9 * smooth(0.4, 1.05, t) ** 1.5; soft = smooth(0.7, 1, t);
    for (let c = 0; c < C; c++) { col(c, t, o); P[c * 2] = o[0]; P[c * 2 + 1] = o[1]; }
    const sheet = (c) => { const u = (c / k) % 1, d = min(hypot(P[c * 2] - P[0], P[c * 2 + 1] - P[1]), hypot(P[c * 2] - P[C * 2 - 2], P[c * 2 + 1] - P[C * 2 - 1])) * R, e = 1 - min(1, d / edgeR), rib = 1 - 0.24 * t * cos(2 * PI * u); return palmM * rib * max(0.3, sqrt(1 - e * e)) * lerp(1, lerp(0.42, 1, Math.abs(sin(PI * u)) ** 0.6), end); };
    const h = (c) => { const flatH = sheet(c), v = lerp(sin(phi(c)) * rootH, max(flatH, lerp(flatH, rib(c), swell)), flat) * (1 + 0.13 * noise2(uAt(c) * 34 + seed, len[c] * 7)); if (r === q.palm) rimH[c] = v; return v; };
    const edge = (c) => max(smooth(0.8, 1, t) * 0.32, (c === 0 || c === C - 1) && t > 0.3 ? 0.4 : 0);
    emit(h, edge, (c, b) => 0.42 + 0.5 * noise2(uAt(c) * 11 + b * 7 + seed, t * 2.2) - 0.25 * t, (c) => lerp(isMain ? 0.86 : 0.7, 1, smooth(0, 0.35, t))); rows++;
  }
  for (let r = 0; r < rows - 1; r++) {
    const a = first + r * ring, b = a + ring; for (let c = 0; c < C - 1; c++) { s.quad(a + c, a + c + 1, b + c + 1, b + c); s.quad(a + C + c + 1, a + C + c, b + C + c, b + C + c + 1); }
    s.quad(a + C, a, b, b + C); s.quad(a + C - 1, a + ring - 1, b + ring - 1, b + C - 1);
  }
  // Tines: each finger's slice of the rim is carried outwards while it closes into a round, tapering tube.
  const rim = first + (rows - 1) * ring, hooks = [];
  for (let i = 0; i < n; i++) {
    const f = fingers[i], L = f.len, tip = min(f.tipM / R, f.w * 0.95), cd = cos(f.aim), sd = sin(f.aim), at = (v) => [f.at[0] + cd * L * v - sd * f.bend * L * 0.5 * v * v, f.at[1] + sd * L * v + cd * f.bend * L * 0.5 * v * v];
    let top = rim + i * k, bot = top + C, along = 0, prev = f.at; const mid = len[i * k + (k >> 1)], stem = isMain ? 0 : root[0] * R; const body = q.tine - q.cap, cap = min(0.7, tip / L);
    for (let r = 1; r <= q.tine; r++) {
      let v, w; const taper = (x) => lerp(f.w, tip, clamp(x) ** 1.5);
      if (r <= body) { const e = r / body; v = (1 - cap) * lerp(e, e * e, 0.55); w = taper(v / (1 - cap)); } else { const a = ((r - body) / q.cap) * PI * 0.5; v = 1 - cap + cap * sin(a) * (f.stub ? 0.5 : 1); w = tip * max(cos(a), 0.03); }
      const c0 = at(v), dx = cd - sd * f.bend * v, dz = sd + cd * f.bend * v, dl = 1 / hypot(dx, dz), px = -dz * dl, pz = dx * dl, join = smooth(0, 0.34, v), up = f.curl * v * v * L * R, th = w * R * lerp(0.78, 1, smooth(0.2, 0.8, v)); along += hypot(c0[0] - prev[0], c0[1] - prev[1]) * R; prev = c0; const start = s.n;
      for (let b = 0; b < 2; b++) for (let c = 0; c <= k; c++) {
        const a = (PI * (c + 0.5)) / (k + 1), j = i * k + c, x = lerp(P[j * 2] + (c0[0] - f.at[0]) * 0.35, c0[0] - cos(a) * w * px, join), z = lerp(P[j * 2 + 1] + (c0[1] - f.at[1]) * 0.35, c0[1] - cos(a) * w * pz, join), h = lerp(rimH[j], sin(a) * th, join) * (1 + 0.1 * (1 - v) * noise2(c * 1.3 + i * 5 + b * 17, v * 6 + seed));
        const id = s.put(x, z, b ? -h : h, up); s.soft[id] = smooth(0.5, 0.15, v); s.uv[id * 2] = uAt(j); s.uv[id * 2 + 1] = lerp(len[j], mid, join) + stem + along; paint(s, id, lerp(0.3, 1.05, smooth(0.05, 0.85, v)) + 0.12 * noise2(i * 3.1 + seed, v * 3), 1, lerp(0.88, 1, v), 0.35 - 0.3 * v + 0.35 * noise2(c + i * 7, v * 2.5 + b));
      }
      for (let c = 0; c < k; c++) { s.quad(top + c, top + c + 1, start + c + 1, start + c); s.quad(bot + c + 1, bot + c, start + k + 1 + c, start + k + 2 + c); }
      s.quad(bot, top, start, start + k + 1); s.quad(top + k, bot + k, start + 2 * k + 1, start + k); top = start; bot = start + k + 1;
    }
    hooks.push({ f, at });
  }
  return hooks;
}

/** Strips of dead velvet hanging off the tines while the antlers are being rubbed clean. */
function hangTatters(s, hooks, r) {
  const { R, side, lift } = s.p;
  for (const { f, at } of hooks) for (let j = r.int(0, 2); j > 0; j--) {
    const v = r.range(0.15, 0.85), [x, z] = at(v), len = r.range(0.04, 0.15), wide = r.range(0.007, 0.016), turn = r.range(0, 6.28), sway = r.range(-0.4, 0.4), n = 6; const p = [x * R * side, lift(x, z) * R + f.curl * v * v * f.len * R, z * R], cx = cos(turn), cz = sin(turn), first = s.n;
    for (let b = 0; b < 2; b++) for (let i = 0; i <= n; i++) { const t = i / n, w = wide * (1 - t * t * 0.8) * (0.8 + 0.4 * r.next()), tw = turn + t * sway * 6, ox = cx * sin(t * 2.2) * 0.02, oz = cz * sin(t * 2.2) * 0.02; for (const e of [-1, 1]) { const k = s.n++, q = k * 3; s.pos[q] = p[0] + ox - sin(tw) * w * e; s.pos[q + 1] = p[1] - len * t * (0.7 + 0.3 * t) + 0.006 * (1 - t); s.pos[q + 2] = p[2] + oz + cos(tw) * w * e; s.uv[k * 2] = e * w; s.uv[k * 2 + 1] = t * len; paint(s, k, b ? 0.9 : 0.35, 1, 1, 0); s.ext[k * 4 + 2] = 1; } }
    for (let i = 0; i < n; i++) { const a = first + i * 2, b = a + 2 * n + 2; s.quad(a, a + 1, a + 3, a + 2); s.quad(b + 1, b, b + 2, b + 3); }
  }
}

const LEVELS = [
  (n) => ({ k: 1, beam: 2, palm: n > 9 ? 2 : 4, tine: n > 9 ? 3 : 4, cap: 1, settle: 0 }),
  (n) => ({ k: n > 9 ? 2 : 3, beam: 5, palm: n > 6 ? 8 : 9, tine: n > 7 ? 8 : 10, cap: 2, settle: 3 }),
  (n) => ({ ...(n > 11 ? { k: 4, beam: 11, palm: 15, tine: 14 } : n > 8 ? { k: 5, beam: 11, palm: 15, tine: 15 } : { k: 6, beam: 14, palm: 18, tine: 17 }), cap: 3, settle: 8 }),
];
/** Geometry in metres with position, normal, uv (metres across, metres from the burr), color, aAnt (wear, base, velvet, occlusion).
 *  opts: {size, points (both sides together), seed, velvet 0..1, side, detail 0 far | 1 mid | 2 first person}. */
export function buildAntler(opts = {}) {
  const p = plan(opts), q = LEVELS[opts.detail ?? 1](p.n), verts = (n, b) => (b + q.palm + 1) * 2 * (n * q.k + 1) + n * q.tine * 2 * (q.k + 1), tris = (n, b) => 2 * ((b + q.palm + 1) * 2 * (n * q.k + 1) + n * q.tine * 2 * (q.k + 1));
  const m = p.main.fingers.length, b = p.brow?.fingers.length || 0, peeling = p.velvet > 0.25 && p.velvet < 0.75 && opts.detail !== 0, s = new Sheet(p, verts(m, q.beam) + (b ? verts(b, 0) : 0) + (peeling ? p.n * 56 : 0), tris(m, q.beam) + (b ? tris(b, 0) : 0) + (peeling ? p.n * 48 : 0));
  const hooks = growHand(s, p.main, q, true); if (p.brow) hooks.push(...growHand(s, p.brow, q, false)); s.settle(q.settle); if (peeling) hangTatters(s, hooks, new RNG(p.seed * 31 + p.side));
  const g = new THREE.BufferGeometry(), a = (name, arr, k) => g.setAttribute(name, new THREE.BufferAttribute(arr.subarray(0, s.n * k), k));
  a('position', s.pos, 3); a('uv', s.uv, 2); a('color', s.col, 3); a('aAnt', s.ext, 4); g.setIndex(new THREE.BufferAttribute(s.n < 65536 ? new Uint16Array(s.idx.subarray(0, s.t)) : s.idx.slice(0, s.t), 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

/** Places junk can hang from, in the same frame as buildAntler, best (outermost, most visible from the eyes) first:
 *  [{pos:[x,y,z], dir:[x,y,z] along the tine, r: thickness there, brow, along(u): point on the tine's axis, 0 root .. 1 tip}] */
export function snagPoints(opts = {}) {
  const p = plan(opts), { R, side, lift } = p, out = [];
  for (const [H, brow] of [[p.main, false], [p.brow, true]]) for (const f of H?.fingers || []) {
    const v = 0.2, P = (u) => { const x = f.at[0] + cos(f.aim) * f.len * u - sin(f.aim) * f.bend * f.len * 0.5 * u * u, z = f.at[1] + sin(f.aim) * f.len * u + cos(f.aim) * f.bend * f.len * 0.5 * u * u; return [x * R * side, lift(x, z) * R + f.curl * u * u * f.len * R, z * R]; };
    const a = P(v), b = P(v + 0.3), d = b.map((q, i) => q - a[i]), l = hypot(...d); out.push({ pos: a, dir: d.map((q) => q / l), r: f.w * R, brow, along: P, score: Math.abs(a[0]) / R - a[2] / R * 0.8 - (f.stub ? 1 : 0) });
  }
  return out.sort((a, b) => b.score - a.score);
}

const GLSL = /* glsl */`
  varying vec4 vAnt; varying vec2 vAuv; varying vec3 vAP, vAN; uniform sampler2D uNoise;
  #ifndef USE_FOG
    uniform vec4 uWeather;
  #endif
  // x = the blood vessels that run from the burr to the tips (raised in velvet, worn grooves in bare bone), y = fine grain.
  vec2 antlerRelief(vec2 uv) {
    vec2 w = uv + (texture2D(uNoise, uv * vec2(1.7, 0.9)).rb - 0.5) * vec2(0.022, 0.03);
    float a = texture2D(uNoise, w * vec2(3.1, 0.42)).a, b = texture2D(uNoise, w * vec2(8.3, 0.95) + 0.37).a, c = texture2D(uNoise, w * vec2(21.0, 2.6) + 0.71).a;
    return vec2(smoothstep(0.3, 1.0, a) * 0.68 + smoothstep(0.3, 1.05, b) * 0.32, c);
  }
  // Where the top folds over into the underside the uv is stretched and would turn every pattern into a barcode: 0 there, 1 where it lies flat.
  float antlerFlat() { vec2 a = dFdx(vAuv), b = dFdy(vAuv); return smoothstep(0.1, 0.35, abs(a.x * b.y - a.y * b.x) / (length(cross(dFdx(vAP), dFdy(vAP))) + 1e-9)); }
  // So the fuzz takes its noise from the position instead. k scales and turns the pattern.
  vec4 antlerNoise(mat2 k) { vec3 w = vAN * vAN; w *= w; w /= w.x + w.y + w.z + 1e-6; return texture2D(uNoise, k * vAP.zy) * w.x + texture2D(uNoise, k * vAP.xz + 0.3) * w.y + texture2D(uNoise, k * vAP.xy + 0.6) * w.z; }
  // Tilt a normal by a height given in metres, without tangents.
  vec3 reliefNormal(vec3 n, vec3 vp, float h, float hx, float hy) { vec3 dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * ((hx - h) * r1 + (hy - h) * r2); return normalize(abs(det) * n - g); }
`;
const mats = {};
/** Shared material for every antler. The geometry carries wear, stain and velvet, so bone and velvet look right with the same one. */
export function antlerMaterial(G) {
  if (mats.antler) return mats.antler; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 }), uNoise = { value: noiseTexture(G) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = uNoise; if (!s.uniforms.uWeather) s.uniforms.uWeather = G.u.uWeather;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aAnt; varying vec4 vAnt; varying vec2 vAuv; varying vec3 vAP, vAN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAnt = aAnt; vAuv = uv; vAP = position; vAN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + GLSL)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec2 rel = antlerRelief(vAuv); float even = antlerFlat(), worn = clamp(vAnt.x, 0.0, 1.0), smoothBone = smoothstep(0.35, 0.95, worn); vec4 blot = texture2D(uNoise, vAuv * vec2(2.3, 1.3));
        // around half velvet it hangs on in ragged patches, longest near the base
        float fuzz = vAnt.z < 0.02 ? 0.0 : vAnt.z > 0.98 ? 1.0 : smoothstep(-0.04, 0.04, vAnt.z - 0.5 + (0.3 - worn) * 0.55 + (texture2D(uNoise, vAuv * vec2(7.5, 0.9)).r - 0.5) * 1.7 + (blot.b - 0.5) * 0.3);
        float groove = rel.x * (1.0 - 0.75 * smoothBone) * mix(0.4, 1.0, even);
        vec3 bone = diffuseColor.rgb * mix(1.12, 0.36, groove) * mix(0.93, 1.07, rel.y) * mix(0.72, 1.3, blot.r); bone = mix(bone, bone * vec3(0.72, 0.6, 0.5), smoothstep(0.55, 0.8, blot.g) * 0.35 * (1.0 - smoothBone));
        bone = mix(bone, vec3(0.055, 0.062, 0.022), smoothstep(0.35, 0.8, vAnt.y) * smoothstep(0.42, 0.62, blot.r) * 0.75);
        // velvet: short dense nap, brushed this way and that, over vessels that stand out like cords
        float nap = 0.5; vec3 velvet = vec3(0.0); if (vAnt.z > 0.02) { nap = antlerNoise(mat2(6.1, 4.3, -4.3, 6.1)).b * 0.5 + antlerNoise(mat2(13.0, -8.4, 8.4, 13.0)).b * 0.5; velvet = mix(vec3(0.062, 0.043, 0.031), vec3(0.15, 0.113, 0.085), worn) * mix(0.45, 1.55, nap) * mix(0.6, 1.4, antlerNoise(mat2(3.0, 0.0, 0.0, 3.0)).r) * mix(1.1, 0.75, rel.x * even); }
        diffuseColor.rgb = mix(bone, velvet, fuzz);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.74, 0.4, smoothBone) + 0.16 * groove, 0.97, fuzz); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, uWeather.y * (1.0 - fuzz * 0.7)); diffuseColor.rgb *= 1.0 - 0.3 * uWeather.y;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 ux = dFdx(vAuv), uy = dFdy(vAuv), a = antlerRelief(vAuv + ux), b = antlerRelief(vAuv + uy); float near = 1.0 - smoothstep(0.001, 0.0035, max(length(ux), length(uy))), k = mix(mix(1.0, 0.25, smoothBone) * -0.0024, 0.0016, fuzz) * even * near, f = 0.0002 * (1.0 - fuzz) * near, g = 0.0006 * fuzz * near;
          normal = reliefNormal(normal, -vViewPosition, rel.x * k + rel.y * f + nap * g, a.x * k + a.y * f + (nap + dFdx(nap)) * g, b.x * k + b.y * f + (nap + dFdy(nap)) * g); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= vAnt.w; reflectedLight.directSpecular *= mix(0.4, 1.0, vAnt.w); reflectedLight.directDiffuse *= mix(0.55, 1.0, vAnt.w);')
      .replace('#include <opaque_fragment>', `{ float nv = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * fuzz * (nv * nv * 2.6); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'antler3'; return (mats.antler = m);
}
