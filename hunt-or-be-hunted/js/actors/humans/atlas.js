// The relief map every garment shares: folds, seams, pockets, zips, wrinkles, eyebrows and the signatures on Gary's cast, drawn stroke by stroke.
// Runs in the browser (texture) and in tools/bake-humans.mjs (the same folds displace the geometry). Pure arithmetic, no DOM.
import { RNG, clamp } from '../../core/math.js';
export const SIZE = 1024;
/** Tiles unroll a body part: u goes round it (0.5 = front, outward side > 0.5, seam at the back), v runs along it from v0 to v1 metres.
 *  px = [x, y, w, h] in texels, span = how much of a turn the width covers (over 1 = padding past the seam), R = radius used to turn degrees into metres. */
export const TILES = {
  jacket: { px: [0, 0, 544, 288], v0: 0.8, v1: 1.52, span: 1.0625, R: 0.2 },
  vest: { px: [544, 0, 480, 288], v0: 0.88, v1: 1.5, span: 1.0625, R: 0.205 },
  leg: { px: [0, 288, 304, 416], v0: 0.12, v1: 1, span: 1.0625, R: 0.08 },
  sleeve: { px: [304, 288, 256, 320], v0: -0.08, v1: 0.56, span: 1.0625, R: 0.063 },
  head: { px: [560, 288, 464, 320], v0: 1.44, v1: 1.81, span: 1.0625, R: 0.088 },
  hips: { px: [0, 704, 416, 160], v0: 0.72, v1: 1.06, span: 1.0625, R: 0.17 },
  tee: { px: [0, 864, 416, 160], v0: 0.86, v1: 1.5, span: 1.0625, R: 0.185 },
  cast: { px: [416, 704, 320, 320], v0: 0, v1: 0.5, span: 1.0625, R: 0.075 },
  face: { px: [736, 704, 288, 320], v0: 1.565, v1: 1.775, span: 0.56, R: 0.095 },
};
const NAMES = Object.keys(TILES), D2R = Math.PI / 180;

class Tile {
  constructor(name) { const t = TILES[name]; Object.assign(this, t); this.name = name; this.w = t.px[2]; this.h = t.px[3]; this.fold = new Float32Array(this.w * this.h); this.trim = new Float32Array(this.w * this.h); this.mask = new Float32Array(this.w * this.h); this.cav = new Float32Array(this.w * this.h); this.hit = new Int32Array(this.w * this.h); this.kx = (t.span * 360) / this.w; this.ky = (t.v1 - t.v0) / this.h; this.u0 = t.span >= 1 ? -180 : -180 * t.span; }
  /** Visit texels near a smooth line through pts = [[degrees, v], ...] with f(texel, signed distance in m, 0..1 along). */
  along(pts, reach, f) {
    const n = pts.length > 2 ? 6 : 1, m = D2R * this.R, N = (pts.length - 1) * n, q = new Float64Array((N + 1) * 2), cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let k = 0; k <= N; k++) { const i = Math.min(pts.length - 2, Math.floor(k / n)), t = k / n - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; q[k * 2] = cr(a[0], b[0], c[0], d[0], t) * m; q[k * 2 + 1] = cr(a[1], b[1], c[1], d[1], t); }
    const { w, h, kx, ky, u0, v0 } = this, r2 = reach * reach, hit = this.hit; let count = 0; const D = (this.D ??= new Float32Array(w * h).fill(1e9)), S = (this.S ??= new Float32Array(w * h)), A = (this.A ??= new Float32Array(w * h));
    for (const wrap of this.span >= 1 ? [-360, 0, 360] : [0]) { const off = wrap * m; for (let k = 0; k < N; k++) {
      const ax = q[k * 2] + off, ay = q[k * 2 + 1], ex = q[k * 2 + 2] + off - ax, ey = q[k * 2 + 3] - ay, il = 1 / (ex * ex + ey * ey + 1e-12); const i0 = Math.max(0, Math.floor(((Math.min(ax, ax + ex) - reach) / m - u0) / kx)), i1 = Math.min(w - 1, Math.ceil(((Math.max(ax, ax + ex) + reach) / m - u0) / kx)); if (i0 > i1) continue; const j0 = Math.max(0, Math.floor((Math.min(ay, ay + ey) - reach - v0) / ky)), j1 = Math.min(h - 1, Math.ceil((Math.max(ay, ay + ey) + reach - v0) / ky));
      for (let j = j0; j <= j1; j++) { const py = v0 + (j + 0.5) * ky - ay; for (let i = i0; i <= i1; i++) { const px = (u0 + (i + 0.5) * kx) * m - ax; let t = (px * ex + py * ey) * il; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = px - ex * t, dy = py - ey * t, d = dx * dx + dy * dy, o = j * w + i; if (d < r2 && d < D[o]) { if (D[o] > 1e8) hit[count++] = o; D[o] = d; S[o] = ex * py - ey * px > 0 ? 1 : -1; A[o] = (k + t) / N; } } }
    } }
    for (let c = 0; c < count; c++) { const o = hit[c]; f(o, Math.sqrt(D[o]) * S[o], A[o]); D[o] = 1e9; }
  }
  /** A fold of cloth: height h, half-width w (m). skew > 0 makes the side to the left of the stroke steep. */
  crease(pts, w, h, skew = 0.45) { this.along(pts, w * 2.6, (i, d, t) => { const taper = Math.sin(Math.PI * clamp(t * 0.96 + 0.02)) ** 0.7, k = d > 0 ? 1 - skew : 1 + skew * 0.5, a = Math.exp(-((d / (w * k)) ** 2)), v = Math.exp(-(((d - w * 1.25 * (1 - skew * 0.4)) / (w * 0.55)) ** 2)); this.fold[i] += h * taper * (a - 0.38 * v); this.cav[i] += taper * (h / 0.007) * (0.5 * v - 0.12 * a); }); }
  /** A sewn or cut line: a groove with raised lips, optional stitches. */
  seam(pts, { w = 0.0022, h = 0.0011, stitch = 0, dash = 0.006 } = {}) { let L = 0; const m = D2R * this.R; for (let i = 1; i < pts.length; i++) L += Math.hypot((pts[i][0] - pts[i - 1][0]) * m, pts[i][1] - pts[i - 1][1]); this.along(pts, 0.012, (i, d, t) => { const a = Math.exp(-((d / w) ** 2)); this.trim[i] -= h * a; this.trim[i] += h * 0.7 * Math.exp(-(((Math.abs(d) - w * 2.2) / (w * 1.5)) ** 2)); this.cav[i] += 0.55 * a; if (stitch) { const s = Math.exp(-(((d - stitch) / 0.0011) ** 2)) * ((t * L / dash) % 1 < 0.62 ? 1 : 0); this.trim[i] += 0.0006 * s; this.cav[i] += 0.3 * s; } }); }
  /** Something sewn on top: a rounded rectangle of cloth from degrees a0..a1 and v b0..b1. */
  patch(a0, a1, b0, b1, { h = 0.0022, r = 0.012, mask = 0, soft = 0.002, belly = 0 } = {}) { const m = D2R * this.R, cx = ((a0 + a1) / 2) * m, cy = (b0 + b1) / 2, hx = ((a1 - a0) / 2) * m, hy = (b1 - b0) / 2; for (const wrap of this.span >= 1 ? [-360, 0, 360] : [0]) for (let j = Math.max(0, Math.floor((b0 - 0.012 - this.v0) / this.ky)); j <= Math.min(this.h - 1, Math.ceil((b1 + 0.012 - this.v0) / this.ky)); j++) for (let i = Math.max(0, Math.floor((a0 + wrap - 6 - this.u0) / this.kx)); i <= Math.min(this.w - 1, Math.ceil((a1 + wrap + 6 - this.u0) / this.kx)); i++) { const x = Math.abs((this.u0 + (i + 0.5) * this.kx - wrap) * m - cx) - hx + r, y = Math.abs(this.v0 + (j + 0.5) * this.ky - cy) - hy + r, d = Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - r, k = clamp(0.5 - d / soft), o = j * this.w + i; if (d > 0.011) continue; this.trim[o] += k * h + (belly && d < 0 ? belly * clamp(-d / 0.03) : 0); if (d > 0) this.cav[o] += 0.65 * Math.exp(-((d / 0.0035) ** 2)); if (mask) this.mask[o] = Math.max(this.mask[o] * (1 - k), k * mask); } }
  /** Paint into the mask channel along a line. */
  ink(pts, w, v = 1, soft = 0.4) { this.along(pts, w * 2, (i, d) => { const k = clamp((w * (1 + soft) - Math.abs(d)) / (w * 2 * soft)); this.mask[i] = Math.max(this.mask[i], k * v); }); }
  bump(deg, v, rx, ry, h, to = this.fold) { const m = D2R * this.R; for (const wrap of [-360, 0, 360]) for (let j = Math.max(0, Math.floor((v - ry * 2.2 - this.v0) / this.ky)); j < Math.min(this.h, (v + ry * 2.2 - this.v0) / this.ky); j++) for (let i = Math.max(0, Math.floor((deg + wrap - (rx * 2.2) / m - this.u0) / this.kx)); i < Math.min(this.w, (deg + wrap + (rx * 2.2) / m - this.u0) / this.kx); i++) { const x = ((this.u0 + (i + 0.5) * this.kx - deg - wrap) * m) / rx, y = (this.v0 + (j + 0.5) * this.ky - v) / ry; to[j * this.w + i] += h * Math.exp(-(x * x + y * y)); } }
  /** Fold height in metres at an angle (degrees from the front) and v. */
  at(deg, v, a = this.fold) { const x = clamp((deg - this.u0) / this.kx - 0.5, 0, this.w - 1.001), y = clamp((v - this.v0) / this.ky - 0.5, 0, this.h - 1.001), i = x | 0, j = y | 0, fx = x - i, fy = y - j, o = j * this.w + i; return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fy) + (a[o + this.w] * (1 - fx) + a[o + this.w + 1] * fx) * fy; }
}

// ---------- what gets drawn ----------
const both = (f) => { f(1); f(-1); };
const DRAW = {
  jacket(t, r) {
    both((s) => {
      const a = (d) => d * s, k = -0.45 * s, j = (x) => x * r.range(0.9, 1.12);
      t.crease([[a(80), 1.37], [a(63), 1.29], [a(44), 1.2], [a(34), 1.12]], 0.017, j(0.0085), k); t.crease([[a(86), 1.34], [a(76), 1.23], [a(60), 1.12], [a(46), 1.05]], 0.02, j(0.009), k); t.crease([[a(74), 1.4], [a(52), 1.36], [a(30), 1.345]], 0.013, j(0.0055), -k); t.crease([[a(94), 1.3], [a(92), 1.18], [a(84), 1.06], [a(70), 0.98]], 0.018, j(0.0075), k);
      t.crease([[a(100), 1.37], [a(122), 1.3], [a(148), 1.24], [a(172), 1.22]], 0.018, j(0.0085), -k); t.crease([[a(98), 1.32], [a(118), 1.22], [a(142), 1.13], [a(160), 1.09]], 0.021, j(0.0095), -k); t.crease([[a(104), 1.4], [a(128), 1.385], [a(150), 1.36]], 0.013, j(0.005), k); t.crease([[a(100), 1.2], [a(112), 1.1], [a(132), 1.02]], 0.018, j(0.007), -k);
      t.crease([[a(28), 1.0], [a(58), 0.975], [a(92), 0.985], [a(118), 1.01]], 0.013, j(0.007), k); t.crease([[a(48), 0.945], [a(80), 0.925], [a(112), 0.945], [a(140), 0.96]], 0.012, j(0.006), -k); t.crease([[a(110), 1.03], [a(140), 1.0], [a(170), 1.01]], 0.013, j(0.0065), k); t.crease([[a(20), 1.05], [a(40), 1.035], [a(66), 1.045]], 0.012, j(0.0045), k);
      for (let i = 0; i < 11; i++) { const d = 14 + i * 15.6 + r.range(-4, 4); t.crease([[a(d), 0.875], [a(d + r.range(-3, 3)), 0.9 + r.range(0, 0.02)], [a(d + r.range(-6, 6)), 0.93 + r.range(0, 0.04)]], r.range(0.007, 0.011), r.range(0.0025, 0.005), 0.2); }
      t.patch(a(s > 0 ? 24 : 56), a(s > 0 ? 56 : 24), 1.21, 1.335, { h: 0.0028, belly: 0.004 }); t.patch(a(s > 0 ? 22.5 : 57.5), a(s > 0 ? 57.5 : 22.5), 1.295, 1.342, { h: 0.0028, r: 0.006 }); t.bump(a(40), 1.306, 0.0055, 0.0055, 0.0022, t.trim); t.patch(a(s > 0 ? 20 : 66), a(s > 0 ? 66 : 20), 0.905, 1.075, { h: 0.003, belly: 0.006 }); t.patch(a(s > 0 ? 18.5 : 67.5), a(s > 0 ? 67.5 : 18.5), 1.025, 1.082, { h: 0.003, r: 0.006 }); t.bump(a(43), 1.04, 0.0055, 0.0055, 0.0022, t.trim);
      t.seam([[a(9), 0.85], [a(9), 1.15], [a(9.5), 1.46]], { stitch: 0.004 }); t.seam([[a(92), 0.86], [a(92), 1.1], [a(90), 1.36]]); t.seam([[a(180), 1.385], [a(130), 1.38], [a(98), 1.4]], { stitch: 0.004 });
    });
    t.patch(-9, 9, 0.84, 1.475, { h: 0.0018, r: 0.004 }); t.seam([[-9, 1.0], [-9, 1.4]], { stitch: -0.004 }); t.seam([[-180, 0.888], [-90, 0.888], [0, 0.888], [90, 0.888], [180, 0.888]], { stitch: 0.005 }); for (let v = 0.9; v < 1.44; v += 0.105) { t.bump(0, v, 0.0062, 0.0062, 0.003, t.trim); t.patch(-1.9, 1.9, v - 0.0062, v + 0.0062, { h: 0, r: 0.006, mask: 0.5 }); }
  },
  vest(t, r) {
    both((s) => { const a = (d) => d * s, k = -0.4 * s; t.crease([[a(70), 1.33], [a(56), 1.24], [a(40), 1.15]], 0.017, 0.0065, k); t.crease([[a(80), 1.22], [a(68), 1.12], [a(48), 1.0]], 0.02, 0.0075, k); t.crease([[a(110), 1.34], [a(130), 1.26], [a(156), 1.2]], 0.017, 0.0065, -k); t.crease([[a(100), 1.2], [a(118), 1.1], [a(146), 1.03]], 0.02, 0.0075, -k); t.crease([[a(60), 0.97], [a(92), 0.955], [a(126), 0.975]], 0.012, 0.005, k); t.crease([[a(24), 1.13], [a(44), 1.115], [a(70), 1.125]], 0.011, 0.004, k); t.seam([[a(5), 0.92], [a(5), 1.2], [a(5.5), 1.4]], { stitch: 0.004 }); t.patch(a(s > 0 ? 20 : 64), a(s > 0 ? 64 : 20), 0.955, 1.045, { h: 0.0024, belly: 0.003 }); });
    t.patch(-180, 180.5, 1.07, 1.112, { h: 0.0007, r: 0.001, mask: 1 }); for (const c of [36, -36, 150, -150]) t.patch(c - 6.4, c + 6.4, 1.112, 1.5, { h: 0.0007, r: 0.001, mask: 1 }); t.along([[0, 0.93], [0, 1.42]], 0.004, (i, d) => { t.cav[i] += 0.8 * Math.exp(-((d / 0.0016) ** 2)); t.trim[i] += 0.0012 * Math.exp(-(((Math.abs(d) - 0.0022) / 0.0012) ** 2)); });
    t.patch(165, 195, 1.17, 1.275, { h: 0.0015, r: 0.004, mask: 0.72 }); word(t, String(1000 + r.int(0, 8999)), 169, 1.198, 0.042, 0.0032, 0.3);
  },
  sleeve(t, r) {
    const c = (p, w, h, k) => t.crease(p.map(([d, v]) => [d + r.range(-4, 4), v + r.range(-0.003, 0.003)]), w, h * r.range(0.9, 1.1), k);
    c([[-112, 0.2], [-52, 0.232], [8, 0.236], [66, 0.214]], 0.0095, 0.0068, 0.45); c([[-124, 0.245], [-60, 0.262], [2, 0.264], [74, 0.25]], 0.0085, 0.0078, 0.4); c([[-104, 0.292], [-46, 0.285], [16, 0.288], [84, 0.3]], 0.0075, 0.0074, -0.3); c([[-118, 0.33], [-56, 0.312], [6, 0.311], [60, 0.334]], 0.0085, 0.0078, -0.45); c([[-88, 0.365], [-30, 0.34], [36, 0.346], [92, 0.372]], 0.0095, 0.006, -0.45);
    c([[-70, 0.05], [-12, 0.095], [44, 0.15], [92, 0.214]], 0.0145, 0.007, 0.4); c([[-30, 0.03], [32, 0.08], [86, 0.148], [130, 0.21]], 0.0145, 0.006, 0.35); c([[-128, 0.04], [-150, 0.11], [-172, 0.18], [-200, 0.235]], 0.0135, 0.006, -0.35); c([[128, 0.05], [152, 0.12], [178, 0.195]], 0.013, 0.005, 0.35); c([[-95, 0.012], [-98, 0.07], [-88, 0.13]], 0.012, 0.0065, 0.3);
    c([[150, 0.35], [92, 0.4], [28, 0.436], [-36, 0.452]], 0.0095, 0.006, -0.4); c([[-150, 0.37], [-96, 0.41], [-40, 0.44]], 0.009, 0.005, 0.4); c([[-120, 0.43], [-50, 0.463], [26, 0.47], [110, 0.452]], 0.0075, 0.0056, -0.35); c([[40, 0.482], [104, 0.492], [170, 0.478], [226, 0.47]], 0.0068, 0.0052, 0.3); c([[-88, 0.497], [-20, 0.502], [52, 0.495]], 0.0055, 0.004, 0.2); c([[-196, 0.44], [-150, 0.455], [-104, 0.484]], 0.0075, 0.0048, 0.3);
    t.bump(178, 0.292, 0.036, 0.04, 0.0058); t.seam([[-180, 0.512], [-90, 0.512], [0, 0.512], [90, 0.512], [180, 0.512]], { stitch: 0.0045, w: 0.0026, h: 0.0016 }); t.seam([[-96, 0.03], [-100, 0.25], [-98, 0.5]], { w: 0.0018 }); t.patch(96, 164, 0.519, 0.541, { h: 0.0022, r: 0.005 });
  },
  leg(t, r) {
    const c = (p, w, h, k) => t.crease(p.map(([d, v]) => [d + r.range(-4, 4), v + r.range(-0.004, 0.004)]), w, h * r.range(0.9, 1.12), k);
    for (const [v, h, k] of [[0.565, 0.0075, 0.4], [0.532, 0.0086, 0.4], [0.503, 0.0084, 0.1], [0.473, 0.0082, -0.4], [0.44, 0.0068, -0.4]]) { const b = (v - 0.503) * 0.5; c([[108, v + b * 1.4], [146, v + b * 0.3], [188, v], [232, v + b * 0.4], [262, v + b * 1.6]], 0.0095, h, k); }
    c([[-96, 0.8], [-52, 0.755], [-12, 0.7], [30, 0.655]], 0.017, 0.0085, -0.35); c([[-92, 0.73], [-50, 0.68], [-14, 0.622]], 0.016, 0.0065, -0.35); c([[-100, 0.85], [-60, 0.838], [-10, 0.82], [40, 0.806]], 0.014, 0.007, -0.3); c([[-120, 0.79], [-152, 0.735], [-190, 0.7]], 0.017, 0.0075, 0.35); c([[84, 0.79], [58, 0.72], [40, 0.64]], 0.016, 0.005, 0.3);
    c([[-74, 0.585], [-30, 0.56], [24, 0.561], [70, 0.582]], 0.0105, 0.0056, 0.35); c([[-66, 0.432], [-22, 0.448], [28, 0.445], [74, 0.426]], 0.0115, 0.0062, -0.4); t.bump(0, 0.505, 0.036, 0.043, 0.006);
    c([[-120, 0.4], [-60, 0.35], [0, 0.322], [58, 0.306]], 0.0135, 0.007, -0.35); c([[130, 0.41], [90, 0.352], [36, 0.3]], 0.0135, 0.0065, 0.35); c([[-180, 0.38], [-140, 0.328], [-86, 0.29]], 0.013, 0.0068, -0.35);
    for (let i = 0; i < 6; i++) { const v = 0.222 + i * 0.0175, d = i * 77 + r.range(-20, 20); c([[d - 75, v + 0.008], [d - 25, v], [d + 30, v + 0.002], [d + 80, v + 0.011]], 0.0082, 0.0078 - i * 0.0006, i % 2 ? 0.3 : -0.3); }
    t.patch(62, 128, 0.575, 0.745, { h: 0.0034, belly: 0.006 }); t.patch(59.5, 130.5, 0.7, 0.756, { h: 0.0032, r: 0.006 }); t.bump(95, 0.714, 0.006, 0.006, 0.0022, t.trim); t.seam([[92, 0.2], [92, 0.4], [92, 0.97]], { stitch: 0.0045 }); t.seam([[-92, 0.2], [-92, 0.5], [-92, 0.84]], { stitch: 0.0045 });
    for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) { const d = t.u0 + (i + 0.5) * t.kx, v = t.v0 + (j + 0.5) * t.ky; t.mask[j * t.w + i] = Math.exp(-((d / 58) ** 2)) * (0.75 * Math.exp(-(((v - 0.7) / 0.13) ** 2)) + 0.6 * Math.exp(-(((v - 0.49) / 0.05) ** 2))) + 0.3 * Math.exp(-(((d - 180) / 60) ** 2) - ((v - 0.86) / 0.09) ** 2); }
  },
  hips(t, r) {
    both((s) => { const a = (d) => d * s, k = 0.4 * s; t.crease([[a(6), 0.835], [a(22), 0.858], [a(46), 0.902], [a(66), 0.935]], 0.011, 0.0068, k); t.crease([[a(4), 0.81], [a(20), 0.822], [a(48), 0.845], [a(76), 0.872]], 0.012, 0.0072, k); t.crease([[a(5), 0.86], [a(18), 0.886], [a(34), 0.925]], 0.009, 0.0045, k); t.crease([[a(174), 0.83], [a(150), 0.838], [a(118), 0.862], [a(92), 0.88]], 0.013, 0.0072, -k); t.crease([[a(172), 0.87], [a(150), 0.885], [a(122), 0.915]], 0.012, 0.005, -k); t.seam([[a(64), 1.03], [a(74), 0.96], [a(90), 0.905]], { stitch: 0.0045 * s }); t.seam([[a(91), 1.03], [a(91), 0.9], [a(91), 0.76]], { stitch: 0.0045 }); t.patch(a(s > 0 ? 124 : 166), a(s > 0 ? 166 : 124), 0.855, 0.985, { h: 0.0022, r: 0.01 }); for (const d of [30, 104, 160]) t.patch(a(d) - 2, a(d) + 2, 0.992, 1.05, { h: 0.0025, r: 0.002 }); });
    t.seam([[5.5, 1.03], [6, 0.93], [3.5, 0.872], [0, 0.858]], { stitch: 0.0045 }); t.seam([[0, 1.03], [0, 0.93], [0, 0.78]]); t.seam([[180, 1.03], [180, 0.9], [180, 0.78]], { stitch: 0.0045 }); t.seam([[-180, 0.998], [-90, 0.998], [0, 0.998], [90, 0.998], [180, 0.998]], { stitch: 0.004 }); t.patch(-2, 2, 1.01, 1.03, { h: 0.002, r: 0.009 });
  },
  tee(t, r) {
    both((s) => { const a = (d) => d * s, k = -0.35 * s; t.crease([[a(78), 1.36], [a(60), 1.26], [a(42), 1.14], [a(30), 1.0]], 0.018, 0.0075, k); t.crease([[a(84), 1.3], [a(72), 1.16], [a(60), 1.02], [a(56), 0.92]], 0.019, 0.0085, k); t.crease([[a(102), 1.34], [a(122), 1.22], [a(144), 1.1], [a(156), 0.96]], 0.02, 0.0085, -k); t.crease([[a(98), 1.24], [a(108), 1.1], [a(118), 0.95]], 0.018, 0.0075, -k); t.crease([[a(20), 1.12], [a(18), 1.0], [a(22), 0.9]], 0.016, 0.0055, k); t.crease([[a(70), 1.04], [a(92), 1.02], [a(118), 1.045]], 0.012, 0.0055, k); t.seam([[a(92), 0.88], [a(92), 1.1], [a(90), 1.34]], { w: 0.0016 }); });
    t.crease([[178, 1.3], [182, 1.15], [178, 0.98]], 0.02, 0.0055, 0.2); t.seam([[-180, 0.905], [-90, 0.905], [0, 0.905], [90, 0.905], [180, 0.905]], { stitch: 0.004, w: 0.0014 });
  },
  head(t, r) {
    const f = (p, w, h) => t.along(p, w * 3, (i, d, u) => { const k = Math.sin(Math.PI * u) ** 0.6; t.trim[i] -= h * k * Math.exp(-((d / w) ** 2)); t.trim[i] += h * 0.5 * k * Math.exp(-(((Math.abs(d) - w * 1.9) / (w * 1.2)) ** 2)); t.cav[i] += 0.55 * k * Math.exp(-((d / w) ** 2)); }), y = (v) => 1.565 + v;
    f([[-27, y(0.166)], [-12, y(0.17)], [0, y(0.168)], [14, y(0.171)], [29, y(0.165)]], 0.0016, 0.0013); f([[-31, y(0.1575)], [-14, y(0.16)], [2, y(0.158)], [17, y(0.161)], [32, y(0.157)]], 0.0017, 0.0015); f([[-24, y(0.176)], [-6, y(0.179)], [12, y(0.177)], [25, y(0.178)]], 0.0015, 0.001);
    both((s) => { const a = (d) => d * s; f([[a(4.2), y(0.1335)], [a(5), y(0.1405)], [a(3.6), y(0.148)]], 0.0015, 0.0013); f([[a(14), y(0.0895)], [a(19.5), y(0.076)], [a(23.5), y(0.062)], [a(24), y(0.05)]], 0.0021, 0.002); f([[a(24.5), y(0.046)], [a(25), y(0.036)], [a(22), y(0.026)]], 0.0018, 0.0011); f([[a(12), y(0.1085)], [a(19), y(0.1015)], [a(29), y(0.1015)], [a(35), y(0.107)]], 0.0016, 0.0013); for (const [v, w] of [[0.123, 0.1285], [0.1165, 0.1165], [0.11, 0.1035]]) f([[a(36.5), y(v)], [a(42), y((v + w) / 2)], [a(48), y(w)]], 0.0012, 0.0009); f([[a(14), y(0.1255)], [a(23), y(0.129)], [a(33), y(0.1255)]], 0.0014, 0.0015); });
    for (const [v, k] of [[-0.022, 1], [-0.045, -1], [-0.066, 1]]) f([[-70, y(v + 0.01 * k)], [-20, y(v)], [30, y(v - 0.003)], [75, y(v + 0.012)]], 0.0017, 0.001);
    for (let i = 0; i < t.trim.length; i++) t.trim[i] += (r.next() - 0.5) * 0.00022;
  },
  // mask channel of `face` holds hair (brows and lashes); fold holds stubble density; trim holds lips; cav holds blood under the skin. Read by the skin shader.
  face(t, r) {
    const y = (v) => 1.565 + v;
    both((s) => { const a = (d) => d * s; for (let i = 0; i < 150; i++) { const u = r.next(), d = 8.5 + 27 * u, arch = 0.1378 + 0.0072 * Math.sin(Math.min(1, u * 1.28) * 2.2) - 0.0075 * Math.max(0, u - 0.62) * 2.2, w = 0.0052 * (1 - 0.62 * u), v = arch + (r.next() - 0.5) * 2 * w, up = 0.0042 * (1 - u * 1.25), L = 1.6 + 1.6 * u; t.ink([[a(d), y(v)], [a(d + L), y(v + up)]], 0.00055, r.range(0.55, 1), 0.7); }
      t.ink([[a(10.8), y(0.1178)], [a(15), y(0.1222)], [a(21.5), y(0.1236)], [a(28), y(0.1222)], [a(33), y(0.1185)]], 0.0009, 0.85, 0.6); t.ink([[a(16), y(0.1133)], [a(23), y(0.1121)], [a(31), y(0.115)]], 0.0006, 0.35, 0.8);
      t.bump(a(30), y(0.09), 0.02, 0.014, 0.75, t.cav); t.bump(a(12), y(0.0785), 0.008, 0.008, 0.8, t.cav); t.bump(a(20), y(0.106), 0.012, 0.004, 0.35, t.cav); });
    t.bump(0, y(0.083), 0.011, 0.01, 0.95, t.cav); t.bump(0, y(0.018), 0.014, 0.01, 0.35, t.cav);
    for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) {
      const d = t.u0 + (i + 0.5) * t.kx, v = t.v0 + (j + 0.5) * t.ky - 1.565, a = Math.abs(d), o = j * t.w + i;
      const top = a < 20 ? 0.0715 - 0.00002 * a * a : 0.0635 + (a - 20) * 0.00062, st = clamp((top - v) / 0.007) * clamp((v + 0.004) / 0.01) * clamp((92 - a) / 10); t.fold[o] = st * (0.86 - 0.35 * Math.exp(-(((v - 0.03) / 0.006) ** 2) - (a / 12) ** 2));
      const x = a / 16.8, up = 0.0635 - 0.0118 * x * x + (a < 3.4 ? -0.0014 * (1 - a / 3.4) : 0), lo = 0.0392 + 0.0124 * x ** 2.4, lip = clamp((up - v) / 0.0016) * clamp((v - lo) / 0.0022) * clamp((1.02 - x) / 0.1); t.trim[o] = lip; t.fold[o] *= 1 - lip;
    }
  },
  /** Well-wishers. */
  cast(t, r) {
    const w = (s, d, v, h, k = 0.5, tilt = 0) => word(t, s, d, v, h, 0.0016, k, tilt);
    w('LINDA', -152, 0.405, 0.03, 0.55, 0.05); heart(t, -58, 0.415, 0.016, 0.55); w('GET WELL', -20, 0.36, 0.02, 0.3, -0.04); w('SOON', 6, 0.325, 0.02, 0.3, -0.04); w('NICE TRY', 78, 0.4, 0.018, 0.8, 0.06); w('GOLF?', 100, 0.33, 0.026, 0.55, 0.12); w('5-0', -140, 0.3, 0.036, 0.8, -0.08); w('DALE', -88, 0.26, 0.026, 0.3, 0.1); w('HA HA', -10, 0.235, 0.028, 0.8, 0.08); w('CALL MOM', 72, 0.24, 0.018, 0.55, -0.05); w('MOOSE 1', -160, 0.19, 0.022, 0.3, 0.06); w('GARY 0', -146, 0.155, 0.022, 0.3, 0.06); w('TOLD YOU', -30, 0.15, 0.02, 0.55, -0.06); w('WALT', 74, 0.155, 0.028, 0.8, 0.05); w('BEER?', 118, 0.09, 0.024, 0.3, -0.07); w('OUCH', -90, 0.08, 0.03, 0.55, 0.09); w('TERRY', 0, 0.07, 0.024, 0.8, 0.02); heart(t, 58, 0.09, 0.013, 0.8); w('MOO', -166, 0.05, 0.03, 0.55, -0.05); w('XO', 88, 0.035, 0.022, 0.55);
    for (let i = 0; i < 5; i++) t.ink([[40 + i * 5.5, 0.43], [41 + i * 5.5, 0.465]], 0.0013, 0.8); t.ink([[37, 0.44], [66, 0.458]], 0.0013, 0.8);
    for (let i = 0; i < 46; i++) { const d = r.range(-180, 180), v = r.range(0, 0.5); t.crease([[d, v], [d + 45, v + r.range(-0.012, 0.012)], [d + 95, v + r.range(-0.02, 0.02)]], r.range(0.003, 0.006), r.range(0.0008, 0.0017), 0.5); }
  },
};
// A stroke font on a 4 x 6 grid, just enough letters for rude messages.
const GLYPH = { A: [[[0, 0], [2, 6], [4, 0]], [[0.8, 2.3], [3.2, 2.3]]], B: [[[0, 0], [0, 6], [2.8, 5.6], [2.6, 3.4], [0, 3.1], [3.4, 2.4], [3, 0.2], [0, 0]]], C: [[[4, 5], [2, 6], [0, 3], [2, 0], [4, 1]]], D: [[[0, 0], [0, 6], [3.2, 5], [3.8, 2.4], [2.4, 0.3], [0, 0]]], E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3.1], [3, 3.1]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3.1], [3, 3.1]]], G: [[[4, 5], [2, 6], [0, 3], [2, 0], [4, 1], [4, 2.8], [2.4, 2.8]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], I: [[[2, 0], [2, 6]]], L: [[[0, 6], [0, 0], [3.8, 0]]], M: [[[0, 0], [0.4, 6], [2, 2.4], [3.6, 6], [4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]], O: [[[2, 6], [0, 3], [2, 0], [4, 3], [2, 6]]], P: [[[0, 0], [0, 6], [3.6, 5.2], [3.4, 3.2], [0, 2.8]]], R: [[[0, 0], [0, 6], [3.6, 5.2], [3.4, 3.4], [0, 2.9], [4, 0]]], S: [[[3.8, 5.2], [2, 6], [0.3, 4.6], [3.6, 1.8], [2, 0], [0, 0.9]]], T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 1.4], [2, 0], [4, 1.4], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1, 0], [2, 3.6], [3, 0], [4, 6]]], X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]], Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], '?': [[[0.4, 4.8], [2, 6], [3.6, 4.6], [2, 2.8], [2, 1.7]], [[2, 0.5], [2, 0.1]]], '-': [[[0.6, 3], [3.4, 3]]], 0: [[[2, 6], [0, 3], [2, 0], [4, 3], [2, 6]]], 1: [[[1, 4.8], [2.2, 6], [2.2, 0]]], 2: [[[0.2, 4.8], [2, 6], [3.8, 4.4], [0, 0], [4, 0]]], 3: [[[0.2, 5.4], [2.4, 6], [3.4, 4.6], [1.6, 3.2], [3.8, 1.7], [2, 0], [0, 0.8]]], 4: [[[3, 0], [3, 6], [0, 2], [4, 2]]], 5: [[[3.8, 6], [0.5, 6], [0.3, 3.4], [2.6, 3.8], [3.8, 1.9], [2, 0], [0, 0.6]]], 6: [[[3.4, 6], [0.6, 3.4], [0.4, 1], [2, 0], [3.8, 1.4], [2.4, 3.2], [0.4, 2]]], 7: [[[0, 6], [4, 6], [1.4, 0]]], 8: [[[2, 3.2], [0.3, 4.6], [2, 6], [3.7, 4.6], [2, 3.2], [0, 1.5], [2, 0], [4, 1.5], [2, 3.2]]], 9: [[[3.6, 3.8], [1.8, 2.8], [0.2, 4.6], [2, 6], [3.6, 4.8], [3.2, 0]]] };
/** Handwriting on a tile: baseline starts at `deg`, `v`; h = letter height in metres. value goes to the mask. */
function word(t, s, deg, v, h, w, value, tilt = 0) { const m = 1 / (D2R * t.R), u = h / 6; let x = 0; for (const ch of s) { const g = GLYPH[ch]; if (g) for (const line of g) { const p = line.map(([a, b]) => { const X = (x + a * 0.8) * u, Y = b * u; return [deg + X * m, v + Y + X * tilt]; }); for (let i = 0; i < p.length - 1; i++) t.ink([p[i], p[i + 1]], w, value, 0.5); } x += g ? 4.1 : 2.6; } }
function heart(t, deg, v, r, value) { const m = 1 / (D2R * t.R), p = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * 6.283; p.push([deg + r * 0.0625 * 16 * Math.sin(a) ** 3 * m, v + r * 0.0625 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]); } for (let i = 0; i < 18; i++) t.ink([p[i], p[i + 1]], 0.0014, value, 0.5); }

let cache = null;
/** All tiles, drawn once. */
export function tiles() { if (cache) return cache; cache = {}; for (const n of NAMES) { const t = (cache[n] = new Tile(n)); DRAW[n](t, new RNG(n.length * 977 + n.charCodeAt(0) * 31)); } return cache; }
/** RGBA8: rg = slope of the relief (x round the limb, y along it), b = 1 - cavity, a = mask. `face` keeps four plain masks instead. */
export function atlasPixels() {
  const T = tiles(), out = new Uint8Array(SIZE * SIZE * 4).fill(128); for (let i = 2; i < out.length; i += 4) { out[i] = 255; out[i + 1] = 0; }
  for (const n of NAMES) { const t = T[n], [X, Y, w, h] = t.px, mx = 1 / (2 * t.kx * D2R * t.R), my = 1 / (2 * t.ky); const H = new Float32Array(w * h); for (let i = 0; i < H.length; i++) H[i] = t.fold[i] + t.trim[i];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i, q = ((Y + j) * SIZE + X + i) * 4; if (n === 'face') { out[q] = 255 * clamp(t.mask[o]); out[q + 1] = 255 * clamp(t.fold[o]); out[q + 2] = 255 * clamp(t.trim[o]); out[q + 3] = 255 * clamp(t.cav[o]); continue; } const l = i ? o - 1 : o, rr = i < w - 1 ? o + 1 : o, d = j ? o - w : o, u = j < h - 1 ? o + w : o; out[q] = 128 + 127 * clamp((H[rr] - H[l]) * mx * 0.8, -1, 1); out[q + 1] = 128 + 127 * clamp((H[u] - H[d]) * my * 0.8, -1, 1); out[q + 2] = 255 * clamp(1 - t.cav[o] * 0.62); out[q + 3] = 255 * clamp(t.mask[o]); } }
  return out;
}
