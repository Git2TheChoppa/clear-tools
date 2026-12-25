// Foliage atlas. Every sprig, frond and tuft is drawn once at load as thousands of tiny needles and leaves (real triangles, on the GPU, multisampled).
// Two textures come out:
//   a  R brightness, G leaf(1) / wood(0), B random per leaf, A coverage. RGB is premultiplied by coverage, so mip levels never pick up dark fringes.
//   b  RG normal in tile space, B thickness (how little light passes), A where snow piles up. Half resolution.
import * as THREE from 'three';
import { RNG, TAU, clamp, lerp, smooth } from '../../core/math.js';
import { paint } from './paint.js';

const ATLAS_W = 2048, ATLAS_H = 1024;
/** Tile rectangles in reference pixels, origin bottom left. */
const TILES = {
  spruceA: [0, 0, 512, 256], spruceB: [512, 0, 512, 256], spruceHang: [1024, 0, 512, 256], fern: [1536, 0, 512, 128], willow: [1536, 128, 512, 128],
  pineA: [0, 256, 256, 256], pineB: [256, 256, 256, 256], birchA: [512, 256, 256, 256], birchB: [768, 256, 256, 256], aspen: [1024, 256, 256, 256],
  apple: [1280, 256, 256, 256], twig: [1536, 256, 256, 256], berry: [1792, 256, 256, 256], grassA: [0, 512, 256, 256], grassB: [256, 512, 256, 256],
  grassSeed: [512, 512, 256, 256], sedge: [768, 512, 256, 256], shrub: [1024, 512, 256, 256], lily: [1280, 512, 256, 256], fireweed: [1536, 512, 128, 256],
  cattail: [1664, 512, 128, 256], lichen: [1792, 512, 128, 256], bunch: [1920, 512, 128, 128], flower: [1920, 640, 128, 128], spruceMass: [0, 768, 512, 256],
  birchMass: [512, 768, 256, 256], pineMass: [768, 768, 256, 256], fernSide: [1024, 768, 256, 256], pondweed: [1280, 768, 256, 256],
  snag: [1536, 768, 256, 256], leafy: [1792, 768, 256, 256],
};
const NAMES = Object.keys(TILES);
/** [u0, v0, u1, v1] of a tile, pulled in slightly so neighbours never bleed. */
export function tileUV(name, inset = 1.5) {
  const [x, y, w, h] = TILES[name];
  return [(x + inset) / ATLAS_W, (y + inset) / ATLAS_H, (x + w - inset) / ATLAS_W, (y + h - inset) / ATLAS_H];
}

/** Collects quads. Coordinates are tile pixels, y up, z 0..1 toward the viewer. */
class Pen {
  constructor(max) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 12);
    this.nor = new Int8Array(max * 16);
    this.dat = new Uint8Array(max * 16);
    this.ox = this.oy = this.tile = 0;
  }
  at(name) {
    this.tile = NAMES.indexOf(name);
    [this.ox, this.oy, this.w, this.h] = TILES[name];
    return this;
  }
  /** a,b = one end, c,d = the other. l0,l1 brightness at each end. */
  quad(ax, ay, bx, by, cx, cy, dx, dy, z, nx, ny, l0, l1, mask, rnd, thick) {
    if (this.n >= this.max) return;
    const i = this.n++, p = this.pos, o = i * 12, X = this.ox, Y = this.oy;
    p[o] = X + ax;
    p[o + 1] = Y + ay;
    p[o + 3] = X + bx;
    p[o + 4] = Y + by;
    p[o + 6] = X + cx;
    p[o + 7] = Y + cy;
    p[o + 9] = X + dx;
    p[o + 10] = Y + dy;
    p[o + 2] = p[o + 5] = p[o + 8] = p[o + 11] = z;
    const N = this.nor, D = this.dat;
    nx = clamp(nx, -0.98, 0.98) * 127;
    ny = clamp(ny, -0.98, 0.98) * 127;
    l0 = clamp(l0 * 0.5) * 255;
    l1 = clamp(l1 * 0.5) * 255;
    mask *= 255;
    rnd = clamp(rnd) * 255;
    thick *= 255;
    for (let k = 0; k < 4; k++) {
      const q = i * 16 + k * 4;
      N[q] = nx;
      N[q + 1] = ny;
      N[q + 2] = this.tile;
      D[q] = k < 2 ? l0 : l1;
      D[q + 1] = mask;
      D[q + 2] = rnd;
      D[q + 3] = thick;
    }
  }
  /** Tapered stroke from a to b. */
  stroke(ax, ay, bx, by, w0, w1, z, o) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l;
    this.quad(
      ax + px * w0,
      ay + py * w0,
      ax - px * w0,
      ay - py * w0,
      bx + px * w1,
      by + py * w1,
      bx - px * w1,
      by - py * w1,
      z,
      o.nx || 0,
      o.ny || 0,
      o.l0 ?? o.l ?? 0.8,
      o.l1 ?? o.l ?? 0.8,
      o.mask ?? 1,
      o.rnd ?? 0.5,
      o.thick ?? 0.4,
    );
  }
  /** Curved twig through points, round in cross-section. */
  twig(pts, w0, w1, z, l = 0.7) {
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1), a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1],
        L = Math.hypot(dx, dy) || 1, px = -dy / L, py = dx / L, wa = lerp(w0, w1, t0), wb = lerp(w0, w1, t1);
      for (const s of [-1, 1])
        this.quad(
          a[0],
          a[1],
          a[0] + px * wa * s,
          a[1] + py * wa * s,
          b[0],
          b[1],
          b[0] + px * wb * s,
          b[1] + py * wb * s,
          z,
          px * s * 0.7,
          py * s * 0.7,
          l * (s > 0 ? 1.1 : 0.8),
          l * (s > 0 ? 1.1 : 0.8),
          0,
          0.5,
          1,
        );
    }
  }
  /** A flat leaf folded slightly along its midrib. prof = half widths along the length (0..1 of `w`). */
  leaf(x, y, ang, len, w, z, { prof, fold = 0.35, tilt = 1, bend = 0, l = 0.8, rnd = 0.5, thick = 0.25, mask = 1, nx = 0, ny = 0, tip = 1 }) {
    const n = prof.length - 1;
    let a = ang, cx = x, cy = y;
    const st = len / n;
    for (let i = 0; i < n; i++) {
      const dx = Math.cos(a), dy = Math.sin(a), ex = cx + dx * st, ey = cy + dy * st, a2 = a + bend / n, px = -dy, py = dx, qx = -Math.sin(a2),
        qy = Math.cos(a2), w0 = prof[i] * w * tilt, w1 = prof[i + 1] * w * tilt, lt = lerp(1, tip, i / n), l2 = lerp(1, tip, (i + 1) / n);
      for (const s of [-1, 1])
        this.quad(
          cx,
          cy,
          cx + px * w0 * s,
          cy + py * w0 * s,
          ex,
          ey,
          ex + qx * w1 * s,
          ey + qy * w1 * s,
          z,
          nx + px * s * fold,
          ny + py * s * fold,
          l * lt * (s > 0 ? 1.06 : 0.92),
          l * l2 * (s > 0 ? 1.06 : 0.92),
          mask,
          rnd,
          thick,
        );
      cx = ex;
      cy = ey;
      a = a2;
    }
  }
}

const curve = (x, y, ang, len, bend, n) => {
  const p = [[x, y]];
  let a = ang;
  for (let i = 0; i < n; i++) {
    x += (Math.cos(a) * len) / n;
    y += (Math.sin(a) * len) / n;
    a += bend / n;
    p.push([x, y]);
  }
  return p;
};
const along = (pts, t) => {
  const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), u = f - i, a = pts[i], b = pts[i + 1];
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), Math.atan2(b[1] - a[1], b[0] - a[0])];
};

/** Needles set all round a twig, like a bottle brush seen from above: dark ones under, bright ones over. */
function brush(P, r, pts, { len = 6, w = 0.66, step = 1.7, z = 0.5, spread = [0.5, 1.05], l = 0.85, rnd = 0.5, fromT = 0, dry = 0 }) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const n = Math.ceil(L / step);
  for (let i = Math.floor(n * fromT); i <= n; i++) {
    const t = i / n, [x, y, a] = along(pts, t);
    const end = smooth(0.9, 1, t);
    for (let k = 0; k < 3; k++) {
      const up = k === 2, s = up ? r.range(-0.55, 0.55) : k ? 1 : -1, sp = up ? s : s * lerp(spread[0], spread[1], r.next()) * (1 - end * 0.55), b = a + sp,
        ln = len * r.range(0.75, 1.15) * (up ? 0.72 : 1), zz = z + (up ? 0.03 : r.range(-0.03, 0.015)), br = l * (up ? r.range(0.95, 1.4) : r.range(0.42, 0.95));
      P.stroke(x, y, x + Math.cos(b) * ln, y + Math.sin(b) * ln, w, w * 0.45, zz, {
        nx: Math.cos(a + 1.57 * Math.sign(s || 1)) * Math.min(1, Math.abs(sp)) * 0.75,
        ny: Math.sin(a + 1.57 * Math.sign(s || 1)) * Math.min(1, Math.abs(sp)) * 0.75, l0: br * 0.62, l1: br * (1.12 + end * 0.3),
        rnd: clamp(rnd + r.range(-0.15, 0.15) + end * 0.35), mask: r.next() < dry ? 0 : 1, thick: 0.72,
      });
    }
  }
}

/** A whole spruce branch seen from above: root at the left edge, tip at the right. */
function spruceSpray(P, r, { gap = 19, half = 116, dry = 0.02, sub = 1, thin = 0, needle = 6.2 }) {
  const H = P.h / 2, W = P.w - 16, axis = curve(2, H + r.range(-3, 3), r.range(-0.03, 0.03), W - 4, r.range(-0.1, 0.1), 14);
  P.twig(axis, 3.2, 0.9, 0.62, 0.55);
  brush(P, r, axis, { z: 0.66, len: needle, fromT: 0.22, rnd: 0.4 });
  const n = Math.floor(W / gap);
  for (let i = 1; i < n; i++)
    for (const s of [-1, 1]) {
      const t = clamp((i + r.range(-0.3, 0.3)) / n, 0.03, 0.97);
      if (r.next() < thin) continue;
      const [x, y, a] = along(axis, t);
      const pr = t < 0.3 ? lerp(0.62, 1, t / 0.3) : Math.pow(1 - (t - 0.3) / 0.7, 0.78), L = Math.max(10, half * pr * r.range(0.74, 1.08)),
        b = a + s * (lerp(1.12, 0.62, t) + r.range(-0.1, 0.1)), z = 0.35 + r.next() * 0.25, tint = r.range(0.25, 0.6), l = r.range(0.72, 1);
      const tw = curve(x, y, b, L, -s * r.range(0.1, 0.45), 6);
      P.twig(tw, 1.3, 0.5, z + 0.02, 0.5);
      brush(P, r, tw, { z: z + 0.04, len: needle, rnd: tint, l, dry });
      const m = Math.floor(L / 12) * sub;
      for (let j = 1; j < m; j++) {
        const u = j / m, sd = j % 2 ? 1 : -1, [qx, qy, qa] = along(tw, u), l2 = (L * (1 - u) * 0.42 + 7) * r.range(0.7, 1.1);
        if (l2 < 7) continue;
        const st = curve(qx, qy, qa + sd * r.range(0.62, 0.95), l2, -sd * 0.25, 3);
        brush(P, r, st, { z: z + r.range(-0.12, 0.05), len: needle * 0.92, rnd: tint + 0.08, l: l * r.range(0.8, 1.05), step: 1.9, dry });
      }
    }
}
/** Drooping curtain: the branch runs along the top edge, twigs hang from it. For skirts seen from the side. */
function spruceCurtain(P, r) {
  const top = P.h - 12, axis = curve(2, top - 8, 0.05, P.w - 14, -0.16, 12);
  P.twig(axis, 2.6, 0.9, 0.7, 0.5);
  brush(P, r, axis, { z: 0.72, len: 6, fromT: 0.1 });
  for (let x = 0; x < 54; x++) {
    const t = clamp((x + r.next()) / 54, 0.02, 0.99), [px, py] = along(axis, t),
      L = lerp(0.62, 1, Math.sin(Math.min(1, t * 1.6) * 1.57)) * lerp(1, 0.3, smooth(0.55, 1, t)) * (P.h - 26) * r.range(0.45, 1), z = 0.25 + r.next() * 0.4,
      l = r.range(0.62, 1);
    const tw = curve(px, py, -1.57 + r.range(0.05, 0.55), L, r.range(-0.35, 0.1), 6);
    P.twig(tw, 1.1, 0.4, z, 0.45);
    brush(P, r, tw, { z: z + 0.03, len: 6, l, rnd: r.range(0.25, 0.6) });
    const m = Math.floor(L / 15);
    for (let j = 1; j < m; j++) {
      const u = j / m, [qx, qy, qa] = along(tw, u), sd = j % 2 ? 1 : -1;
      brush(P, r, curve(qx, qy, qa + sd * r.range(0.5, 0.9), (1 - u) * L * 0.3 + 8, -sd * 0.4, 3), {
        z: z + r.range(-0.1, 0.04), len: 5.8, l: l * r.range(0.8, 1.05), step: 2, rnd: 0.45,
      });
    }
  }
}
/** A pine bough: twigs fork off it left and right, and every shoot ends in a star of long needles. */
function pineTufts(P, r, { boughs, shoots, needle, dense }) {
  const base = curve(P.w / 2 + r.range(-6, 6), 2, 1.57 + r.range(-0.1, 0.1), P.h * 0.6, r.range(-0.2, 0.2), 6);
  P.twig(base, 2.6, 1.2, 0.4, 0.6);
  for (let i = 0; i < boughs; i++) {
    const t = lerp(0.16, 1, (i + r.range(-0.2, 0.2)) / (boughs - 1)), s = i % 2 ? 1 : -1, [x, y] = along(base, clamp(t)),
      a = 1.57 + s * lerp(1.3, 0.2, clamp(t)) * r.range(0.8, 1.12), L = P.h * lerp(0.44, 0.24, clamp(t)) * r.range(0.8, 1.1),
      bough = curve(x, y, a, L, (1.57 - a) * 0.45, 5);
    P.twig(bough, 1.6, 0.9, 0.42, 0.6);
    for (let j = 0; j < shoots; j++) {
      const u = lerp(0.3, 1, (j + r.next() * 0.6) / (shoots - 0.4)), [qx, qy, qa] = along(bough, u), z = 0.3 + r.next() * 0.36,
        tw = curve(qx, qy, qa + (j % 2 ? 1 : -1) * r.range(0.25, 0.8) * (1.15 - u), needle * r.range(0.6, 1), 0, 2), tint = r.range(0.2, 0.7), high = r.range(0.72, 1.08);
      P.twig(tw, 0.9, 0.7, z, 0.6);
      for (let k = 0; k < dense; k++) {
        const back = r.next(), [px, py, pa] = along(tw, 1 - back * 0.9), sp = r.gauss() * lerp(0.62, 1.05, back), b = pa + sp,
          ln = needle * r.range(0.65, 1.15) * (1 - Math.abs(sp) * 0.1), zz = z + r.range(-0.1, 0.12), lit = high * lerp(0.5, 1.15, (zz - z + 0.1) / 0.22);
        P.stroke(px, py, px + Math.cos(b) * ln, py + Math.sin(b) * ln, 0.72, 0.36, zz, {
          nx: Math.cos(b) * 0.55, ny: Math.sin(b) * 0.55, rnd: clamp(tint + r.range(-0.12, 0.12)), thick: 0.62, l0: lit * 0.6, l1: lit * 1.12,
        });
      }
    }
  }
}
const BIRCH = [0.12, 0.78, 1, 0.82, 0.42, 0.04], ROUND = [0.2, 0.82, 1, 0.94, 0.62, 0.08], LANCE = [0.15, 0.7, 1, 0.88, 0.5, 0.05],
  OVAL = [0.1, 0.72, 1, 1, 0.72, 0.12];
/** Drooping broadleaf spray: twigs from the top centre, leaves on short stalks. */
function leafSpray(P, r, { n, len, w, prof, twigs = 7, droop = 1, spread = 1.1, thick = 0.2, hole = 0 }) {
  const cx = P.w / 2, top = P.h - 4, lines = [];
  const main = curve(cx + r.range(-8, 8), top, -1.57 + r.range(-0.2, 0.2), P.h * 0.8, r.range(-0.35, 0.35), 8);
  P.twig(main, 2.1, 0.7, 0.5, 0.55);
  lines.push(main);
  for (let i = 0; i < twigs; i++) {
    const t = lerp(0.04, 0.72, (i + r.next() * 0.6) / twigs), [x, y, a] = along(main, t), s = i % 2 ? 1 : -1, L = P.h * lerp(0.52, 0.26, t) * r.range(0.8, 1.1),
      tw = curve(x, y, a + s * spread * r.range(0.75, 1.1), L, -s * r.range(0.3, 0.9) * droop, 6);
    P.twig(tw, 1.3, 0.5, 0.5 + r.range(-0.1, 0.1), 0.55);
    lines.push(tw, tw);
    for (let k = 0; k < 2; k++) {
      const [px, py, pa] = along(tw, r.range(0.3, 0.7)), q = curve(px, py, pa + r.sign() * r.range(0.5, 0.9), L * 0.4, 0, 3);
      P.twig(q, 0.7, 0.4, 0.5, 0.55);
      lines.push(q);
    }
  }
  for (let i = 0; i < n; i++) {
    const ln = r.pick(lines), t = Math.sqrt(r.next()), [x, y, a] = along(ln, t), z = 0.1 + r.next() * 0.85,
      ta = lerp(a + r.sign() * r.range(0.5, 1.5), -1.57 + r.range(-0.6, 0.6), 0.55), pl = len * r.range(0.25, 0.6), lx = x + Math.cos(ta) * pl,
      ly = y + Math.sin(ta) * pl;
    if (lx < 6 || lx > P.w - 6 || ly < 6 || (hole && r.next() < hole)) continue;
    const s = r.range(0.72, 1.12), tl = 0.4 + 0.6 * Math.abs(Math.cos(r.range(0, 3.1))), nx = r.range(-0.55, 0.55), ny = r.range(-0.35, 0.6),
      lit = lerp(0.62, 1.08, z) * r.range(0.86, 1.12), rnd = r.next();
    P.stroke(x, y, lx, ly, 0.5, 0.5, z - 0.01, { mask: 0.6, l: 0.7, rnd, thick: 0.4 });
    P.leaf(lx, ly, ta + r.range(-0.5, 0.5), len * s, w * s, z, { prof, tilt: tl, bend: r.range(-0.4, 0.4), l: lit, rnd, nx, ny, thick });
    if (len > 12)
      P.stroke(lx, ly, lx + Math.cos(ta) * len * s * 0.2, ly + Math.sin(ta) * len * s * 0.2, 0.5, 0.35, z + 0.004, { l: lit * 1.25, rnd, thick: 0.4 });
  }
}
function fernFrond(P, r) {
  const H = P.h / 2, W = P.w - 14, axis = curve(3, H, 0.02, W, -0.06, 14);
  P.twig(axis, 1.9, 0.5, 0.75, 0.9);
  const n = 34;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const t = lerp(0.12, 0.985, (i + (s > 0 ? 0.25 : 0)) / n), [x, y, a] = along(axis, t),
        pr = t < 0.34 ? lerp(0.5, 1, (t - 0.12) / 0.22) : Math.pow(1 - (t - 0.34) / 0.66, 0.86), L = (H - 5) * pr * r.range(0.93, 1.03) + 2,
        b = a + s * lerp(1.34, 0.92, t), z = 0.4 + r.next() * 0.2, pin = curve(x, y, b, L, -s * 0.28, 5), m = Math.max(3, Math.floor(L / 3.1)),
        lit = r.range(0.8, 1.02), rnd = clamp(0.35 + t * 0.4 + r.range(-0.1, 0.1));
      P.twig(pin, 0.8, 0.35, z + 0.05, 0.85);
      for (let j = 0; j < m; j++)
        for (const q of [-1, 1]) {
          const u = (j + 0.5) / m, [px, py, pa] = along(pin, u), l2 = Math.max(1.6, 6.6 * (1 - u * 0.78) * Math.min(1, 0.55 + pr * 0.6));
          P.leaf(px, py, pa + q * r.range(0.95, 1.2), l2, 1.75, z + r.range(-0.02, 0.02), {
            prof: [0.75, 1, 0.8, 0.1], l: lit * r.range(0.88, 1.08), rnd, ny: 0.2 * q, thick: 0.2, fold: 0.25,
          });
        }
    }
}
function willowWand(P, r) {
  const H = P.h / 2, axis = curve(3, H + r.range(-3, 3), 0, P.w - 26, r.range(-0.14, 0.14), 12);
  P.twig(axis, 2.2, 0.7, 0.45, 0.8);
  for (let i = 0; i < 84; i++) {
    const t = lerp(0.06, 1, i / 83), [x, y, a] = along(axis, t), s = i % 2 ? 1 : -1, z = 0.2 + r.next() * 0.7, L = lerp(40, 24, t) * r.range(0.75, 1.1);
    P.leaf(x, y, a + s * r.range(0.35, 1.0) * (1 - smooth(0.93, 1, t)), L, L * 0.2, z, {
      prof: LANCE, bend: -s * r.range(-0.2, 0.7), tilt: r.range(0.55, 1), l: lerp(0.65, 1.05, z), rnd: r.next(), nx: r.range(-0.4, 0.4), ny: s * 0.3,
      thick: 0.22,
    });
  }
}
/** Low bush: woody stems fanning up from the bottom centre, small oval leaves. */
function bush(P, r, { stems = 13, len = 13, w = 5, n = 26, prof = OVAL, berries = 0, up = 1, fan = 1 }) {
  for (let i = 0; i < stems; i++) {
    const f = (i + r.next()) / stems, a = 1.57 + (0.5 - f) * 2.0 * fan + r.range(-0.12, 0.12),
      L = P.h * up * r.range(0.6, 0.95) * (1 - Math.abs(f - 0.5) * 0.6), z = 0.2 + r.next() * 0.4,
      st = curve(P.w / 2 + (f - 0.5) * 60, 2, a, L, (f - 0.5) * r.range(-0.4, 1), 7);
    P.twig(st, 1.5, 0.6, z, 0.6);
    const tw = [st];
    for (let k = 0; k < 4; k++) {
      const [x, y, b] = along(st, r.range(0.25, 0.85)), q = curve(x, y, b + r.sign() * r.range(0.4, 0.9), L * r.range(0.18, 0.36), 0, 3);
      P.twig(q, 0.8, 0.4, z, 0.6);
      tw.push(q);
    }
    for (let k = 0; k < n; k++) {
      const q = r.pick(tw), t = lerp(0.18, 1, Math.sqrt(r.next())), [x, y, b] = along(q, t), zz = clamp(z + r.range(-0.2, 0.4)), hgt = y / P.h;
      if (x < 7 || x > P.w - 7 || y > P.h - 8) continue;
      P.leaf(x, y, b + r.range(-1.3, 1.3), len * r.range(0.7, 1.15), w * r.range(0.8, 1.1), zz, {
        prof, tilt: r.range(0.4, 1), l: lerp(0.45, 1.05, zz) * lerp(0.6, 1.1, hgt), rnd: r.next(), nx: r.range(-0.5, 0.5), ny: r.range(-0.1, 0.6), thick: 0.3,
      });
    }
    for (let k = 0; k < berries; k++) {
      const [x, y] = along(r.pick(tw), r.range(0.4, 0.95));
      P.leaf(x - 3, y - 3, 0, 6.5, 3.2, clamp(z + 0.42), { prof: [0.2, 0.85, 1, 0.85, 0.2], fold: 0.5, l: 0.35, mask: 0, rnd: 1, thick: 1 });
    }
  }
}
/** Grass blades fanning up from the bottom edge. */
function tuft(P, r, { n = 34, w = 2.1, h = 0.92, lean = 0.5, base = 0.34, seed = 0, curl = 0.6 }) {
  for (let i = 0; i < n; i++) {
    const f = r.gauss(), x0 = P.w / 2 + f * P.w * base, a0 = 1.57 - f * lean + r.range(-0.12, 0.12), L = P.h * h * r.range(0.5, 1) * (1 - Math.abs(f) * 0.25),
      z = 0.1 + r.next() * 0.8, bend = -(f * curl) + r.range(-0.6, 0.6), lit = lerp(0.6, 1.08, z), rnd = r.next(), pts = curve(x0, -3, a0, L, bend, 7),
      wd = w * r.range(0.7, 1.15);
    for (let k = 0; k < 7; k++) {
      const t = k / 7, u = (k + 1) / 7, wa = wd * Math.pow(1 - t, 0.6) * Math.min(1, 0.7 + t * 2), wb = wd * Math.pow(1 - u, 0.6);
      P.stroke(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], wa, Math.max(0.25, wb), z, {
        l0: lit * lerp(0.42, 1.05, t), l1: lit * lerp(0.42, 1.05, u), rnd, nx: r.range(-0.3, 0.3), ny: 0.2, thick: lerp(0.5, 0.2, t),
      });
    }
  }
  for (let i = 0; i < seed; i++) {
    const f = r.gauss(), pts = curve(P.w / 2 + f * P.w * 0.2, -3, 1.57 - f * 0.4, P.h * r.range(0.72, 0.93), -f * 0.3 + r.range(-0.12, 0.12), 8),
      z = 0.5 + r.next() * 0.45, rnd = r.range(0.75, 1);
    for (let k = 0; k < 8; k++)
      P.stroke(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 0.95, 0.75, z, { l0: lerp(0.5, 1, k / 8), l1: lerp(0.5, 1, (k + 1) / 8), rnd, thick: 0.4 });
    const open = r.next() < 0.5, from = open ? 0.66 : 0.76;
    for (let k = 0; k < 40; k++) {
      const u = k / 39, t = lerp(from, 1, u), [x, y, a] = along(pts, t), s = k % 2 ? 1 : -1, l = r.range(0.62, 1.02); // some heads are loose panicles, some tight spikes
      if (open) {
        const L = lerp(17, 4, u) * r.range(0.5, 1.1), b = a + s * r.range(0.35, 0.8), ex = x + Math.cos(b) * L, ey = y + Math.sin(b) * L;
        P.stroke(x, y, ex, ey, 0.35, 0.25, z, { l: l * 0.8, rnd, thick: 0.3 });
        P.leaf(ex, ey, b - s * 0.3, 4.6, 0.95, z + 0.02, { prof: [0.4, 1, 0.1], l, rnd, thick: 0.35 });
      } else P.leaf(x, y, a + s * r.range(0.12, 0.4), lerp(7.5, 3.5, u), 0.95, z + 0.02, { prof: [0.4, 1, 0.7, 0.1], l, rnd, thick: 0.35 });
    }
  }
}
function twigs(P, r) {
  const grow = (x, y, a, L, w, d, z) => {
    const p = curve(x, y, a, L, r.range(-0.4, 0.4), 5);
    P.twig(p, w, w * 0.55, z, r.range(0.7, 1));
    if (d > 0) {
      const n = d > 2 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const [px, py, pa] = along(p, lerp(0.28, 0.98, (i + r.next() * 0.7) / n));
        grow(px, py, pa + r.sign() * r.range(0.35, 0.95), L * r.range(0.42, 0.66), w * 0.55, d - 1, z + r.range(-0.06, 0.06));
      }
    }
  };
  grow(P.w / 2, 0, 1.57, P.h * 0.62, 3.4, 4, 0.5);
  grow(P.w / 2, 4, 1.95, P.h * 0.5, 2.2, 3, 0.45);
  grow(P.w / 2, 4, 1.15, P.h * 0.5, 2.2, 3, 0.45);
}
function lilyPads(P, r) {
  const pad = (x, y, R, z, notch) => {
    const n = 26, tone = r.range(0.85, 1.05), rnd = r.next();
    for (let i = 0; i < n; i++) {
      const a0 = notch + 0.16 + (i / n) * (TAU - 0.32), a1 = notch + 0.16 + ((i + 1) / n) * (TAU - 0.32), R0 = R * (1 + 0.02 * Math.sin(a0 * 7)),
        R1 = R * (1 + 0.02 * Math.sin(a1 * 7));
      P.quad(
        x,
        y,
        x + Math.cos(a0) * R0 * 0.9,
        y + Math.sin(a0) * R0 * 0.9,
        x,
        y,
        x + Math.cos(a1) * R1 * 0.9,
        y + Math.sin(a1) * R1 * 0.9,
        z,
        0,
        0,
        tone * (i % 2 ? 0.92 : 1),
        tone * (i % 2 ? 0.92 : 1),
        1,
        rnd,
        0.5,
      );
      P.quad(
        x + Math.cos(a0) * R0 * 0.9,
        y + Math.sin(a0) * R0 * 0.9,
        x + Math.cos(a0) * R0,
        y + Math.sin(a0) * R0,
        x + Math.cos(a1) * R1 * 0.9,
        y + Math.sin(a1) * R1 * 0.9,
        x + Math.cos(a1) * R1,
        y + Math.sin(a1) * R1,
        z,
        Math.cos(a0) * 0.5,
        Math.sin(a0) * 0.5,
        tone * 1.15,
        tone * 1.15,
        1,
        clamp(rnd + 0.3),
        0.4,
      );
      if (i % 3 === 0) P.stroke(x, y, x + Math.cos(a0) * R * 0.85, y + Math.sin(a0) * R * 0.85, 0.9, 0.3, z + 0.01, { l: tone * 1.18, rnd, thick: 0.5 });
    }
  };
  pad(82, 172, 74, 0.5, 0.6);
  pad(186, 188, 58, 0.6, 2.4);
  pad(150, 72, 66, 0.55, 4.4);
  pad(50, 52, 44, 0.7, 5.6);
  pad(222, 104, 30, 0.8, 3.3);
}
function lilyFlower(P, r) {
  for (let ring = 0; ring < 3; ring++)
    for (let i = 0; i < 9; i++) {
      const a = ((i + ring * 0.33) / 9) * TAU, L = [52, 42, 28][ring];
      P.leaf(64, 64, a, L, 9, 0.3 + ring * 0.15, { prof: [0.5, 0.9, 1, 0.7, 0.08], l: [0.8, 0.95, 1.05][ring], rnd: 0.96, thick: 0.15, mask: 0.5, fold: 0.3 });
    }
  for (let i = 0; i < 40; i++) {
    const a = r.range(0, TAU), L = r.range(4, 13);
    P.stroke(64, 64, 64 + Math.cos(a) * L, 64 + Math.sin(a) * L, 1.2, 1, 0.9, { mask: 0.5, l: 1, rnd: 0.72 });
  }
}
function fireweed(P, r) {
  const st = curve(64, 0, 1.57 + r.range(-0.05, 0.05), P.h - 8, r.range(-0.08, 0.08), 12);
  P.twig(st, 1.9, 0.6, 0.5, 0.9);
  for (let i = 0; i < 46; i++) {
    const t = lerp(0.06, 0.66, i / 45), [x, y] = along(st, t), s = i % 2 ? 1 : -1, z = 0.2 + r.next() * 0.6;
    P.leaf(x, y, 1.57 - s * r.range(0.7, 1.35), lerp(46, 26, t) * r.range(0.8, 1.05), 3.9, z, {
      prof: LANCE, bend: -s * r.range(0.1, 0.9), tilt: r.range(0.5, 1), l: lerp(0.62, 1.05, z), rnd: r.range(0.1, 0.7), ny: 0.3, thick: 0.22,
    });
  }
  for (let i = 0; i < 34; i++) {
    // a spire of blossoms, buds at the tip
    const t = lerp(0.6, 0.98, i / 33), [x, y] = along(st, t), s = i % 2 ? 1 : -1, open = t < 0.86, b = 1.57 - s * r.range(0.7, 1.4),
      k = lerp(1, 0.5, (t - 0.6) / 0.26) * r.range(0.75, 1.15), rnd = r.range(0, 0.75), l = r.range(0.7, 1.15);
    if (!open) {
      P.leaf(x, y, b, 8, 1.6, 0.7, { prof: LANCE, l: 0.8, rnd, mask: 0.5, thick: 0.3 });
      continue;
    }
    const cx = x + Math.cos(b) * 13 * k, cy = y + Math.sin(b) * 13 * k;
    P.stroke(x, y, cx, cy, 0.7, 0.5, 0.45, { mask: 0, l: 0.8 });
    for (let q = 0; q < 4; q++)
      P.leaf(cx, cy, q * 1.57 + r.next(), 8 * k, 3.2 * k, 0.5 + r.next() * 0.4, {
        prof: [0.4, 0.9, 1, 0.5], l: l * r.range(0.9, 1.1), rnd, mask: 0.5, thick: 0.15,
      });
  }
}
function cattail(P, r) {
  for (let i = 0; i < 9; i++) {
    const f = (i - 4) / 4, z = 0.2 + r.next() * 0.5, pts = curve(64 + f * 12, -2, 1.57 - f * 0.16, P.h * r.range(0.72, 0.97), -f * r.range(0.1, 0.9), 9),
      rnd = r.next();
    for (let k = 0; k < 9; k++)
      P.stroke(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 2.5 * Math.pow(1 - k / 9, 0.45), 2.5 * Math.pow(1 - (k + 1) / 9, 0.45), z, {
        l0: lerp(0.5, 1, k / 9), l1: lerp(0.5, 1, (k + 1) / 9), rnd, nx: 0.3 * r.sign(), thick: 0.4,
      });
  }
  for (const [x, h] of [
    [56, 0.8],
    [74, 0.68],
  ]) {
    const pts = curve(x, 0, 1.57 + r.range(-0.04, 0.04), P.h * h, 0, 4), e = pts[4];
    P.twig(pts, 1.2, 1, 0.75, 1);
    for (let k = 0; k < 9; k++) {
      const c = Math.sin(((k + 0.5) / 9) * 3.14), y = e[1] + k * 4.4;
      for (const s of [-1, 1])
        P.quad(
          e[0],
          y,
          e[0] + s * (3.4 + c * 1.6),
          y,
          e[0],
          y + 4.6,
          e[0] + s * (3.4 + c * 1.6),
          y + 4.6,
          0.8,
          s * 0.8,
          0,
          s > 0 ? 0.44 : 0.3,
          s > 0 ? 0.44 : 0.3,
          0,
          0.9,
          1,
        );
    }
    P.stroke(e[0], e[1] + 40, e[0], e[1] + 54, 0.8, 0.3, 0.8, { mask: 0, l: 0.8 });
  }
}
/** Old man's beard: pale strands hanging from the top edge. */
function beard(P, r) {
  for (let i = 0; i < 70; i++) {
    const x = P.w / 2 + r.gauss() * 62, L = P.h * r.range(0.3, 0.95) * (1 - Math.abs(x - P.w / 2) / 95),
      pts = curve(x, P.h, -1.57 + r.range(-0.12, 0.12), L, r.range(-0.4, 0.4), 6), z = r.next(), l = r.range(0.7, 1.1);
    for (let k = 0; k < 6; k++) {
      P.stroke(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 0.8, 0.6, z, { l, rnd: 0.5, thick: 0.2 });
      for (let q = 0; q < 3; q++) {
        const [px, py, pa] = along(pts, (k + r.next()) / 6), b = pa + r.sign() * r.range(0.4, 0.9);
        P.stroke(px, py, px + Math.cos(b) * 7, py + Math.sin(b) * 7, 0.5, 0.3, z, { l: l * 0.9, rnd: 0.6, thick: 0.2 });
      }
    }
  }
}
/** Six-leaved whorl with a red berry cluster, seen from above. */
function bunchberry(P, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.2, l = r.range(0.85, 1.05), rnd = r.next();
    P.leaf(64, 64, a, i % 2 ? 56 : 48, 17, 0.3 + (i % 2) * 0.1, { prof: OVAL, l, rnd, fold: 0.3, thick: 0.25, nx: Math.cos(a) * 0.25, ny: Math.sin(a) * 0.25 });
    for (const s of [-1, 0, 1])
      P.stroke(64 + Math.cos(a) * 6, 64 + Math.sin(a) * 6, 64 + Math.cos(a + s * 0.2) * 44, 64 + Math.sin(a + s * 0.2) * 44, 0.6, 0.3, 0.45, {
        l: l * 1.25, rnd, thick: 0.3,
      });
  }
  for (let i = 0; i < 8; i++) {
    const a = r.range(0, TAU), d = i ? r.range(3, 8) : 0;
    P.leaf(64 + Math.cos(a) * d - 4, 64 + Math.sin(a) * d, 0, 8, 4, 0.7 + i * 0.02, {
      prof: [0.2, 0.85, 1, 0.85, 0.2], fold: 0.6, l: 0.9, mask: 0, rnd: 1, thick: 1,
    });
  }
}
function pondweed(P, r) {
  for (let i = 0; i < 7; i++) {
    const f = (i - 3) / 3, pts = curve(P.w / 2 + f * 14, 0, 1.57 - f * 0.3, P.h * r.range(0.7, 0.95), r.range(-0.7, 0.7), 8), z = 0.2 + r.next() * 0.4;
    P.twig(pts, 1.1, 0.6, z, 0.8);
    for (let k = 0; k < 15; k++) {
      const [x, y, a] = along(pts, 0.12 + (k / 15) * 0.88), s = k % 2 ? 1 : -1;
      P.leaf(x, y, a - s * r.range(0.5, 1.2), r.range(17, 26), 5, z + r.range(-0.1, 0.3), {
        prof: OVAL, bend: s * 0.5, tilt: r.range(0.5, 1), l: r.range(0.65, 1), rnd: r.next(), thick: 0.15,
      });
    }
  }
}

/** Bigger clumps for the mid-distance trees: several sprays overlapped in one tile. */
function spruceTier(P, r) {
  const c = P.w / 2, top = P.h - 8;
  for (let i = 0; i < 150; i++) {
    const f = r.range(-1, 1), a = Math.abs(f), x = c + f * (P.w / 2 - 34), y = top - 26 * a - r.range(0, P.h * 0.62) * (1 - a * 0.25), s = Math.sign(f) || 1,
      L = r.range(26, 52), z = 0.15 + r.next() * 0.7 + a * 0.05, l = lerp(0.5, 1.05, z) * lerp(1.05, 0.72, (top - y) / P.h),
      tw = curve(x, y, -1.57 + s * r.range(0.45, 1.15) * (0.4 + a), L, -s * r.range(0.1, 0.7), 4);
    if (y - L * 0.8 < 5) continue;
    brush(P, r, tw, { z, len: 7, l, step: 2, w: 0.85, rnd: r.range(0.25, 0.6) });
    for (const q of [-1, 1]) {
      const [px, py, pa] = along(tw, r.range(0.3, 0.6));
      brush(P, r, curve(px, py, pa + q * 0.8, L * 0.45, -q * 0.3, 3), { z: z - 0.03, len: 6, l: l * 0.95, step: 2.1, w: 0.85 });
    }
  }
}
function leafMass(P, r, { n, len, w, prof }) {
  const c = P.w / 2;
  const blobs = Array.from({ length: 15 }, () => {
    const a = r.range(0, TAU), d = Math.sqrt(r.next()) * 78;
    return [c + Math.cos(a) * d, c + Math.sin(a) * d * 0.94, r.range(26, 44), r.next()];
  });
  P.twig(
    [
      [c, 4],
      [c + 3, P.h * 0.62],
    ],
    2.4,
    1.1,
    0.12,
    0.5,
  );
  for (const [x, y] of blobs) {
    const y0 = lerp(6, Math.min(y, P.h * 0.6), r.range(0.1, 0.8));
    P.twig(curve(c + 1.5, y0, Math.atan2(y - y0, x - c), Math.hypot(x - c, y - y0), 0, 3), 1.3, 0.5, 0.12, 0.5);
  }
  for (let i = 0; i < n; i++) {
    const [bx, by, R, bz] = r.pick(blobs), a = r.range(0, TAU), d = Math.sqrt(r.next()) * R, x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d * 0.8,
      z = clamp(0.1 + bz * 0.5 + r.next() * 0.35), up = (y - by) / R;
    if (x < 9 || x > P.w - 9 || y < 9 || y > P.h - 9) continue;
    P.leaf(x, y, r.range(-2.4, -0.7), len * r.range(0.75, 1.15), w * r.range(0.75, 1.1), z, {
      prof, tilt: r.range(0.45, 1), l: lerp(0.55, 1.0, z) + up * 0.16, rnd: r.next(), nx: ((x - bx) / R) * 0.6, ny: up * 0.6, thick: 0.25,
    });
  }
}
function fernPlant(P, r) {
  for (let i = 0; i < 11; i++) {
    const f = (i + r.next() * 0.6) / 11, a = lerp(2.75, 0.4, f), L = P.h * lerp(0.62, 0.9, 1 - Math.abs(f - 0.5) * 1.6) * r.range(0.85, 1.05),
      z = 0.15 + r.next() * 0.6, ax = curve(P.w / 2, 3, lerp(a, 1.57, 0.4), L, (a - 1.57) * 0.95, 9), lit = lerp(0.62, 1.05, z), rnd = r.next();
    P.twig(ax, 1.4, 0.4, z, 0.8);
    for (let k = 2; k < 27; k++)
      for (const s of [-1, 1]) {
        const t = k / 27, [x, y, b] = along(ax, t), pr = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
        P.leaf(x, y, b + s * 1.15, 30 * pr * r.range(0.85, 1.05) + 3, 3.3, z + r.range(-0.03, 0.03), {
          prof: [0.7, 1, 0.85, 0.5, 0.1], bend: -s * 0.4, l: lit * r.range(0.85, 1.1), rnd, ny: 0.25, thick: 0.2,
        });
      }
  }
}

function drawAll(P) {
  const r = (n) => new RNG(7000 + n);
  spruceSpray(P.at('spruceA'), r(1), {});
  spruceSpray(P.at('spruceB'), r(2), { gap: 23, thin: 0.12, half: 108, dry: 0.09, needle: 6 });
  spruceCurtain(P.at('spruceHang'), r(3));
  fernFrond(P.at('fern'), r(4));
  willowWand(P.at('willow'), r(5));
  pineTufts(P.at('pineA'), r(6), { boughs: 7, shoots: 4, needle: 27, dense: 40 });
  pineTufts(P.at('pineB'), r(7), { boughs: 6, shoots: 4, needle: 31, dense: 40 });
  leafSpray(P.at('birchA'), r(8), { n: 190, len: 14.5, w: 5.4, prof: BIRCH, twigs: 9, droop: 1.2 });
  leafSpray(P.at('birchB'), r(9), { n: 140, len: 15, w: 5.6, prof: BIRCH, twigs: 7, droop: 0.8, spread: 0.9 });
  leafSpray(P.at('aspen'), r(10), { n: 160, len: 13.5, w: 6.7, prof: ROUND, twigs: 8, droop: 0.5, spread: 1.2 });
  leafSpray(P.at('apple'), r(11), { n: 96, len: 25, w: 8.2, prof: OVAL, twigs: 7, droop: 0.4, spread: 1.15, thick: 0.4 });
  twigs(P.at('twig'), r(12));
  bush(P.at('berry'), r(13), { stems: 17, len: 12, w: 4.4, n: 30, berries: 3 });
  tuft(P.at('grassA'), r(14), { n: 46 });
  tuft(P.at('grassB'), r(15), { n: 34, w: 2.5, lean: 0.8, curl: 1.3, h: 0.8 });
  tuft(P.at('grassSeed'), r(16), { n: 20, h: 0.62, seed: 11 });
  tuft(P.at('sedge'), r(17), { n: 80, w: 1.5, lean: 1.0, base: 0.16, curl: 1.5, h: 0.95 });
  bush(P.at('shrub'), r(18), { stems: 17, len: 10.5, w: 5, n: 50, prof: ROUND, fan: 1.05 });
  lilyPads(P.at('lily'), r(19));
  lilyFlower(P.at('flower'), r(20));
  fireweed(P.at('fireweed'), r(21));
  cattail(P.at('cattail'), r(22));
  beard(P.at('lichen'), r(23));
  bunchberry(P.at('bunch'), r(24));
  spruceTier(P.at('spruceMass'), r(25));
  leafMass(P.at('birchMass'), r(26), { n: 400, len: 12, w: 4.4, prof: BIRCH });
  pineTufts(P.at('pineMass'), r(27), { boughs: 13, shoots: 6, needle: 18, dense: 28 });
  fernPlant(P.at('fernSide'), r(28));
  pondweed(P.at('pondweed'), r(29));
  twigs(P.at('snag'), r(30));
  leafMass(P.at('leafy'), r(31), { n: 300, len: 15, w: 6, prof: ROUND });
}

/** Soft white pads lying along the branches, drawn only into the snow channel. */
function drawSnow(P) {
  const r = new RNG(99), blob = (x, y, rx, ry, k) => P.quad(x - rx, y - ry, x + rx, y - ry, x - rx, y + ry, x + rx, y + ry, 0.5, 0, 0, k * 2, k * 2, 1, 0, 0);
  for (const t of ['spruceA', 'spruceB']) {
    P.at(t);
    const H = P.h / 2;
    for (let i = 0; i < 46; i++) {
      const f = i / 45, pr = f < 0.3 ? lerp(0.6, 1, f / 0.3) : Math.pow(1 - (f - 0.3) / 0.7, 0.8);
      blob(f * (P.w - 40) + 14, H + r.range(-6, 6), r.range(20, 30), r.range(14, 24) * (0.4 + pr * 0.6), 0.95);
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) blob(f * (P.w - 40) + 20 + k * 12, H + s * pr * r.range(20, 96), r.range(12, 22), r.range(9, 17), r.range(0.5, 0.95));
    }
  }
  for (const t of ['spruceHang', 'spruceMass', 'pineMass', 'pineA', 'pineB']) {
    P.at(t);
    for (let i = 0; i < 90; i++) {
      const x = r.range(16, P.w - 16), y = r.range(P.h * 0.3, P.h - 14);
      blob(x, y, r.range(12, 26), r.range(7, 15), r.range(0.45, 0.95) * lerp(0.6, 1, y / P.h));
    }
  }
  for (const t of ['fern', 'willow', 'berry', 'shrub', 'fernSide', 'sedge', 'leafy']) {
    P.at(t);
    for (let i = 0; i < 40; i++) blob(r.range(12, P.w - 12), r.range(P.h * 0.35, P.h - 10), r.range(10, 22), r.range(6, 13), r.range(0.4, 0.8));
  }
}

const VERT = /* glsl */ `
attribute vec4 aN, aM; uniform vec4 uRect[TILES]; varying vec4 vM; varying vec2 vN, vP, vQ; flat varying vec4 vR;
void main() {
  vR = uRect[int(aN.z + 0.5)]; vP = position.xy; vN = aN.xy / 127.0; vM = aM;
  vQ = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  gl_Position = vec4(position.xy / vec2(${ATLAS_W}.0, ${ATLAS_H}.0) * 2.0 - 1.0, 1.0 - position.z * 1.8, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec4 vM; varying vec2 vN, vP, vQ; flat varying vec4 vR;
void main(){ if (vP.x < vR.x + 1.0 || vP.y < vR.y || vP.x > vR.z - 1.0 || vP.y > vR.w - 1.0) discard;
#if PASS == 0
  gl_FragColor = vec4(vM.rgb, 1.0);
#elif PASS == 1
  gl_FragColor = vec4(vN * 0.5 + 0.5, vM.a, 0.0);
#else
  float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, sqrt(d) * vM.r);
#endif
}`;

/** Draws the atlas. scale 1 = 2048x1024. Returns {a, b, dispose}. */
export function buildAtlas(G, scale = 1) {
  const r = G.renderer, W = Math.round(ATLAS_W * scale), H = Math.round(ATLAS_H * scale);
  const rects = NAMES.map((n) => {
    const [x, y, w, h] = TILES[n];
    return new THREE.Vector4(x, y, x + w, y + h);
  });
  const mesh = (P, pass) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P.pos.subarray(0, P.n * 12), 3));
    g.setAttribute('aN', new THREE.BufferAttribute(P.nor.subarray(0, P.n * 16), 4));
    g.setAttribute('aM', new THREE.BufferAttribute(P.dat.subarray(0, P.n * 16), 4, true));
    const ix = new Uint32Array(P.n * 6);
    for (let i = 0; i < P.n; i++) {
      const v = i * 4;
      ix.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
    }
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    const mat = (p, o = {}) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        defines: { PASS: p, TILES: NAMES.length },
        uniforms: { uRect: { value: rects } },
        side: THREE.DoubleSide,
        toneMapped: false,
        ...o,
      });
    const m = new THREE.Mesh(
      g,
      pass === 2
        ? mat(2, {
          blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false,
          depthWrite: false,
        })
        : null,
    );
    m.mats = pass === 2 ? null : [mat(0), mat(1)];
    m.frustumCulled = false;
    return m;
  };
  const flat = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.5, 0.5, 0.5, 0.0); }',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  flat.frustumCulled = false;
  flat.renderOrder = -1;
  const ink = new Pen(170000);
  drawAll(ink);
  const white = new Pen(4000);
  drawSnow(white);
  const plants = mesh(ink, 0), snow = mesh(white, 2);
  snow.renderOrder = 1;
  const table = new THREE.Scene(), anisotropy = Math.min(4, G.quality.aniso);
  table.add(flat, plants, snow);
  const [A] = paint(r, { w: W, h: H, samples: 4, anisotropy }, (eye) => {
    snow.visible = flat.visible = false;
    plants.material = plants.mats[0];
    r.render(table, eye);
  });
  const [B] = paint(r, { w: W >> 1, h: H >> 1, anisotropy }, (eye) => {
    snow.visible = flat.visible = true;
    plants.material = plants.mats[1];
    r.render(table, eye);
  });
  for (const m of [plants, snow, flat]) m.geometry.dispose();
  for (const m of [...plants.mats, snow.material, flat.material]) m.dispose();
  return {
    a: A.texture,
    b: B.texture,
    quads: ink.n,
    size: new THREE.Vector2(W, H),
    dispose() {
      A.dispose();
      B.dispose();
    },
  };
}
