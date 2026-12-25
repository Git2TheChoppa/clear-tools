// Campground shapes: tents, tables, chairs, kitchens, the honourable blue cabin. All face -Z, origin on the ground under the middle.
import { v3, curve, catenary } from './kit.js';
import { SIGN } from './signs.js';
import { clamp, lerp, smooth } from '../../core/math.js';

const { mix } = v3, TAU = Math.PI * 2;
export const ALU = { l: 'paint', c: [0.5, 0.5, 0.49], r: 0.36, m: 0.9, j: 0.04 }, DARK = { l: 'paint', c: [0.025, 0.025, 0.026], r: 0.6, j: 0 },
  IRON = { l: 'rust', c: [0.16, 0.15, 0.15], r: 0.75, m: 0.2, j: 0.05 }, PINE = { l: 'wood', c: [0.42, 0.29, 0.165], r: 0.82 },
  GREY = { l: 'wood', c: [0.31, 0.27, 0.22], r: 0.9, j: 0.18 }, ROPE = { l: 'rope', c: [0.46, 0.38, 0.25], r: 0.95 },
  CLOTH = { l: 'canvas', c: [0.62, 0.56, 0.42], r: 0.93, tr: 0.7 }, TINT = { l: 'paint', c: [1, 1, 1], tint: 1, r: 0.42, j: 0 },
  STONE = { l: 'rock', c: [0.36, 0.35, 0.34], r: 0.93, j: 0.2 };
const paint = (c, r = 0.45, o) => ({ l: 'paint', c, r, j: 0.04, ...o });
export const peg = (k, x, z, lx = 0, lz = 0) => {
  k.use(ALU); k.cyl([x + lx * 0.05, 0.09, z + lz * 0.05], [x - lx * 0.03, -0.06, z - lz * 0.03], 0.007, 0.004, { seg: 4 });
};
/** Guy rope from a to a peg at b, with its little tensioner. */
export const guy = (k, a, b) => {
  k.use(ROPE, { c: [0.7, 0.62, 0.45] }); k.tube([a, b], 0.0045, { seg: k.n(4, 3), cap: '' });
  if (k.hi) { k.use(DARK); const m = mix(a, b, 0.62); k.box(m[0], m[1], m[2], 0.016, 0.034, 0.016, {}); peg(k, b[0], b[2], a[0] - b[0], a[2] - b[2]); }
};

/** Cloth from vertex `from` on glows with a lantern burning at [x, y, z] behind it; e = how much a metre away. */
const lit = (k, from, [X, Y, Z], e) => k.paint(from, (x, y, z, nx, ny, nz, c) => {
  const a = x - X, b = y - Y, d = z - Z, q = a * a + b * b + d * d;
  c.e = (e * 1.35 * (0.25 + Math.abs(a * nx + b * ny + d * nz) / Math.sqrt(q + 1e-4)) * smooth(-0.15, 0.4, y)) / (0.35 + q);
});

/** Two-pole dome with a rain fly and a porch. Tint = fly colour. o.accent = the other colour. */
export function dome(k, o = {}) {
  const W = o.W ?? 1.3, D = o.D ?? 1.15, H = o.H ?? 1.42, acc = o.accent || [0.32, 0.33, 0.34],
    pole = (sx, sz, a, s = 1, h = H) => [sx * W * s * Math.cos(a), h * Math.sin(a), sz * D * s * Math.cos(a)], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const face = (i, s, h, u, v0, v, sag) => {
    const a = lerp(v0, 1, v) * Math.PI / 2, A = pole(...C[i], a, s, h), B = pole(...C[(i + 1) % 4], a, s, h), p = mix(A, B, u),
      q = Math.sin(Math.PI * u) * Math.sin(a * 2) * sag;
    p[0] *= 1 - q; p[2] *= 1 - q; p[1] -= q * 0.25; return p;
  };
  const n = k.n(9, 4), m = k.n(8, 4), all = k.nv; k.use({ l: 'nylon', c: [0.10, 0.105, 0.11], r: 0.7 });
  for (let i = 0; i < 4; i++) k.grid(n, 2, (u, v) => face(i, 0.97, H * 0.95, u, 0, v * 0.16, 0.03), { flip: false }); // bathtub floor
  k.use({ l: 'nylon', c: [0.40, 0.39, 0.36], r: 0.75, tr: 0.5 });
  for (let i = 0; i < 4; i++) k.grid(n, k.n(4, 2), (u, v) => face(i, 0.965, H * 0.95, u, 0.14, v * 0.6, 0.06), {});
  const fly = { l: 'nylon', c: [1, 1, 1], tint: 1, r: 0.55, tr: 0.85, j: 0, g: 0.06 }, from = k.nv; k.use(fly);
  const skirt = 0.24, wall = (i, u, v) => { const p = face(i, 1.05, H * 1.02, u, 0.13, v, 0.1); p[1] += 0.03 * Math.sin(u * Math.PI) * (1 - v) ** 3; return p; };
  for (const i of [1, 2, 3]) {
    k.use(fly); k.grid(n, m, (u, v) => wall(i, u, lerp(skirt, 1, v)), { two: 0.006 }); k.use(fly, { tint: 0, c: acc });
    k.grid(n, 1, (u, v) => wall(i, u, v * skirt), { two: 0.006 });
  }
  // the porch: the front panel pulled forward, one side rolled back
  const porch = (u, v, v0 = 0.02) => {
    const p = face(0, 1.05, H * 1.02, u, v0, v, 0.04), e = Math.pow(Math.sin(Math.PI * clamp(u, 0.001, 0.999)), 0.7) * Math.pow(1 - v, 1.35); p[2] -= 0.95 * e;
    p[0] *= 1 - 0.14 * e; p[1] += 0.05 * e * (1 - v); return p;
  };
  k.use(fly); k.grid(k.n(7, 3), m, (u, v) => porch(u * 0.52, lerp(skirt, 1, v)), { two: 0.006 }); k.use(fly, { tint: 0, c: acc });
  k.grid(k.n(7, 3), 1, (u, v) => porch(u * 0.52, v * skirt), { two: 0.006 }); k.use(fly);
  k.grid(k.n(6, 3), k.n(4, 2), (u, v) => porch(lerp(0.52, 1, u), lerp(0.66, 1, v)), { two: 0.006 }); k.use({ ...fly, r: 0.6 });
  k.tube([0.03, 0.2, 0.4, 0.55, 0.66].map((v) => porch(0.985, v)), (t) => 0.05 + 0.015 * Math.sin(t * 9), { seg: k.n(8, 5), cap: 'round' });
  lit(k, all, [0, H * 0.6, 0], 0.042); k.use({ l: 'nylon', c: [0.017, 0.014, 0.012], r: 0.9, in: 1, e: 0.9 });
  k.grid(k.n(10, 5), k.n(6, 3), (u, v) => {
    const t = u * Math.PI, p = face(0, 0.955, H * 0.95, 0.5, 0.05, 0.02 + 0.6 * v * Math.sin(t) ** 0.6, 0.05); p[0] = -Math.cos(t) * 0.46 * (1 - 0.35 * v); p[2] -= 0.012;
    return p;
  }, {}); // doorway
  k.use(paint(acc, 0.6));
  for (const c of C) k.tube([...Array(k.n(9, 5))].map((_, i, q) => pole(...c, lerp(0.06, 1, i / (q.length - 1)) * Math.PI / 2, 1.062, H * 1.03)), 0.014,
    { seg: k.n(6, 4) });
  k.tube([...Array(k.n(8, 4))].map((_, i, q) => { const p = porch(0.52, i / (q.length - 1)); p[2] -= 0.006; return p; }), 0.011, { seg: 4 });
  k.paint(from, (x, y, z, nx, ny, nz, c) => { c.g = Math.max(c.g, 0.42 * smooth(0.22, 0.02, y)); });
  for (const [sx, sz] of C) guy(k, pole(sx, sz, 0.72, 1.06), [sx * (W + 0.75), 0.01, sz * (D + 0.62)]); guy(k, porch(0.5, 0.5), [0, 0.01, -D - 1.75]);
  return { box: [W, H / 2, D], mass: 9 };
}

/** Canvas wall tent of a proper autumn camp: ridge pole, stove pipe, flaps tied back, someone's cot inside. */
export function wallTent(k) {
  const W = 1.75, D = 2.1, w = 1.35, h = 2.35, n = k.n(10, 4), inner = { l: 'canvas', c: [0.38, 0.33, 0.23], in: 1, tr: 0.5 }; k.use(CLOTH, { g: 0.12 });
  const from = k.nv;
  k.mirror(() => {
    k.grid(n, k.n(8, 3), (u, v) => {
      const z = lerp(-D - 0.28, D + 0.2, u), x = lerp(0, W + 0.24, v),
        y = lerp(h, w - 0.1, v) - 0.07 * Math.sin(v * Math.PI) - 0.04 * Math.sin(u * Math.PI) - 0.012 * Math.sin(u * 22) * v;
      return [x, y, z];
    }, { two: 0.01, inner, flip: false });
    k.use(CLOTH, { g: 0.2 });
    k.grid(n, k.n(5, 2), (u, v) => [W + 0.03 * Math.sin(u * 14 + v * 3) * (1 - v), v * (w - 0.075), lerp(-D, D, u)], { two: 0.008, inner, flip: false });
  });
  k.use(CLOTH);
  k.grid(k.n(12, 6), k.n(6, 3), (u, v) => {
    const x = (u * 2 - 1) * W, top = lerp(h - 0.05, w - 0.08, Math.abs(x) / W); return [x, top * v, D - 0.02 + 0.03 * Math.sin(u * 17) * (1 - v)];
  }, { two: 0.008, inner, flip: false }); // back
  k.mirror(() => {
    k.use(CLOTH);
    k.grid(k.n(5, 2), k.n(7, 3), (u, v) => {
      const x0 = lerp(0.72, 0.1, smooth(0.45, 1, v)), x = lerp(W, x0, u), top = lerp(h - 0.05, w - 0.08, x / W);
      return [x, top * v, -D + 0.02 - 0.05 * u * Math.sin(v * 3 + 0.6) + 0.025 * Math.sin(u * 13)];
    }, { two: 0.008, inner, flip: false });
    k.use(CLOTH, { c: [0.56, 0.5, 0.37] });
    k.tube([[0.74, 0.05, -D - 0.05], [0.7, 0.7, -D - 0.09], [0.62, 1.15, -D - 0.06], [0.3, 1.75, -D - 0.02]], (t) => 0.055 + 0.03 * Math.sin(t * 7 + 1),
      { seg: k.n(7, 4), cap: 'round' });
  });
  k.paint(from, (x, y, z, nx, ny, nz, c) => { c.g = Math.max(c.g, 0.5 * smooth(0.4, 0, y)); }); lit(k, from, [0, 1.85, -0.4], 0.035);
  k.use({ l: 'log', c: [0.36, 0.25, 0.14] }); k.tube([[0, h + 0.03, -D - 0.7], [0.02, h - 0.02, 0], [0, h + 0.03, D + 0.45]], 0.045, { cap: 'end' });
  for (const z of [-D - 0.42, D + 0.3]) k.mirror(() => k.cyl([0.85, 0, z], [-0.1, h + 0.28, z], 0.04, 0.032, { cap: 'end', seg: k.n(9, 5) }));
  k.mirror(() => {
    k.use({ l: 'log', c: [0.33, 0.24, 0.14] }); k.tube([[W + 0.62, 0.98, -D - 0.3], [W + 0.62, 0.99, D + 0.3]], 0.03, { cap: 'end' });
    for (const z of [-D, D]) k.cyl([W + 0.62, 0, z], [W + 0.62, 1.05, z], 0.032, 0.03, { seg: k.n(8, 5) }); k.use(ROPE);
    for (let i = 0; i <= k.n(4, 2); i++) { const z = lerp(-D, D, i / k.n(4, 2)); k.tube([[W + 0.24, w - 0.1, z], [W + 0.62, 0.99, z]], 0.006, { seg: 4, cap: '' }); }
  });
  k.use(IRON); k.cyl([0.95, 1.6, 0.9], [0.95, 2.75, 0.9], 0.055, 0.055, { seg: k.n(12, 6) });
  k.lathe([[0.1, 0], [0.12, 0.02], [0, 0.1]], { at: [0.95, 2.8, 0.9], seg: k.n(12, 6) }); k.use(ALU, { r: 0.6 });
  k.at([0.95, 1.76, 0.9], [0, 0, -0.53], () => k.box(0, 0, 0, 0.36, 0.012, 0.36, {}));
  // inside: cots, stove, lamp
  k.use({ l: 'ground', c: [0.17, 0.13, 0.085], in: 1 }); k.box(0, 0.006, 0, W * 2 - 0.1, 0.012, D * 2 - 0.1, { skip: '-y' });
  k.use({ l: 'canvas', c: [0.14, 0.16, 0.09], in: 1 }); k.rbox(-1.2, 0.42, 0.5, 0.72, 0.1, 2.0, 0.04); k.use({ l: 'fabric', c: [0.32, 0.05, 0.035], in: 1 });
  k.rbox(-1.2, 0.52, 0.72, 0.7, 0.16, 1.5, 0.07, { puff: 0.1 }); k.use(IRON, { in: 1 }); k.rbox(0.95, 0.5, 0.9, 0.42, 0.42, 0.62, 0.05);
  k.cyl([0.95, 0.7, 0.9], [0.95, 1.7, 0.9], 0.055, 0.055, { seg: 8 }); k.use({ l: 'paint', c: [0.9, 0.42, 0.1], e: 0.9, in: 1 });
  k.box(0.95, 0.46, 0.584, 0.2, 0.1, 0.012, {}); lampAt(k, 0, 1.72, -0.4); return { box: [W, h / 2, D], mass: 60 };
}
/** A small camping lantern hanging at a point (its glow follows the instance power). */
export function lampAt(k, x, y, z, s = 1) {
  k.use(paint([0.05, 0.12, 0.07], 0.4)); k.lathe([[0, 0], [0.07, 0], [0.075, 0.05], [0.05, 0.07]], { at: [x, y, z], seg: k.n(12, 6) });
  k.lathe([[0.052, 0.2], [0.085, 0.21], [0.04, 0.27], [0, 0.275]], { at: [x, y, z], seg: k.n(12, 6) }); k.use({ l: 'paint', c: [1, 0.62, 0.26], r: 0.2, e: 1 * s, j: 0 });
  k.lathe([[0.045, 0.07], [0.056, 0.13], [0.046, 0.2]], { at: [x, y, z], seg: k.n(12, 6) });
  if (k.hi) {
    k.use(ALU);
    k.tube([...Array(7)].map((_, i) => { const a = (i / 6) * Math.PI; return [x + Math.cos(a) * 0.08, y + 0.2 + Math.sin(a) * 0.13, z]; }), 0.004, { seg: 4 });
  }
}

/** Glamping bell tent on a deck: bed, rug, mirror ball, more cushions than guests. */
export function bell(k) {
  const R = 2.35, w = 0.62, h = 2.95, dy = 0.2, N = 12, seg = k.n(48, 24), inner = { l: 'canvas', c: [0.52, 0.44, 0.31], in: 1, tr: 0.75 }, open = 0.40, r = k.r;
  k.use({ ...PINE, c: [0.36, 0.26, 0.16] });
  for (let i = 0; i < k.n(30, 8); i++) {
    const m = k.n(30, 8), x = -2.9 + (5.8 * (i + 0.5)) / m, L = Math.sqrt(Math.max(0, 9.0 - x * x));
    k.box(x, dy - 0.02, -0.25, 5.8 / m - 0.012, 0.04, L * 1.0 + 2.4, { grain: 'z', bevel: 0.004 });
  }
  k.use(GREY, { in: 1 }); for (const z of [-2.4, -0.6, 1.2]) k.box(0, dy / 2 - 0.02, z, 5.0, dy - 0.03, 0.1, {});
  // canvas: scalloped between the guy points, front third of the wall left open under an A-frame
  const P = (a, t) => {
    const q = ((a / TAU) * N) % 1, sc = 1 - 0.035 * Math.sin(Math.PI * q) ** 2 * smooth(0, 0.35, t);
    let rr = lerp(R * 1.04, 0.1, t) * sc, y = lerp(w, h, t) - 0.2 * Math.sin(Math.PI * t) * (1 - 0.25 * t); const f = Math.abs(((a + Math.PI) % TAU) - Math.PI);
    const lift = smooth(0.52, 0.0, f) * smooth(0.9, 0.0, t); y += lift * 1.12 * (1 - t); rr += lift * 0.12; return [Math.sin(a) * rr, y + dy, -Math.cos(a) * rr];
  };
  const all = k.nv; k.use(CLOTH, { c: [0.68, 0.62, 0.48] }); k.grid(seg, k.n(12, 5), (u, v) => P(u * TAU, v), { two: 0.012, inner, wrap: true, flip: true });
  k.grid(k.n(40, 18), 1, (u, v) => {
    const a = lerp(open, TAU - open, u), p = P(a, 0); return [p[0] * 0.965, lerp(dy, p[1] - 0.01, v), p[2] * 0.965];
  }, { two: 0.01, inner, flip: true }); // roof, wall
  k.grid(k.n(60, 24), 1, (u, v) => {
    const a = u * TAU, p = P(a, 0); return [p[0] * (1.0 + 0.012 * v), p[1] - v * (0.12 + 0.05 * Math.abs(Math.sin(u * 30 * Math.PI))), p[2] * (1 + 0.012 * v)];
  }, { two: 0.006, flip: false }); // valance
  k.mirror(() => {
    k.use(CLOTH, { c: [0.66, 0.6, 0.46] });
    k.grid(k.n(6, 3), k.n(8, 4), (u, v) => {
      const s = Math.sin(v * Math.PI), x0 = Math.sin(open) * R * 0.97, z0 = -Math.cos(open) * R * 0.99, top = 1.72, e = lerp(0.03, x0, (1 - v) ** 0.8),
        x = lerp(x0, lerp(e, x0 * 0.72, s * 0.8), u);
      return [x * (1 - 0.25 * v), dy + v * top, z0 - 0.04 - 0.1 * u + 0.05 * Math.sin(u * 9 + v * 2)];
    }, { two: 0.008, inner, flip: true });
  });
  lit(k, all, [0.1, 1.3, 0], 0.09);
  k.mirror(() => {
    k.use({ l: 'log', c: [0.36, 0.26, 0.15] });
    k.cyl([Math.sin(open) * R + 0.06, dy, -Math.cos(open) * R - 0.1], [0.02, dy + 2.02, -R - 0.18], 0.032, 0.03, { seg: k.n(8, 5) });
  });
  k.use({ l: 'log', c: [0.38, 0.27, 0.16], in: 1 }); k.cyl([0, dy, 0], [0, h + dy + 0.12, 0], 0.045, 0.035, { seg: k.n(10, 6) }); k.use(CLOTH, { c: [0.35, 0.2, 0.09] });
  k.lathe([[0.16, -0.12], [0.12, 0.02], [0.04, 0.07], [0, 0.07]], { at: [0, h + dy, 0], seg: k.n(12, 6) });
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU; if (Math.abs(((a + Math.PI) % TAU) - Math.PI) < 0.3) continue; const p = P(a, 0); guy(k, p, [p[0] * 1.62, 0.01, p[2] * 1.62]);
  }
  // inside
  const I = { in: 1 }; k.use({ ...PINE, ...I }); k.rbox(0.0, dy + 0.2, 1.05, 1.5, 0.3, 1.95, 0.03); k.use({ l: 'fabric', c: [0.72, 0.7, 0.64], ...I });
  k.rbox(0, dy + 0.44, 1.05, 1.46, 0.26, 1.9, 0.09); k.use({ l: 'signB', c: [0.5, 0.5, 0.5], ...I });
  k.at([0, dy + 0.586, 0.72], [-Math.PI / 2, 0, 0], () => k.picture(SIGN.quilt, 1.4, 1.2));
  for (const x of [-0.38, 0.38]) {
    k.use({ l: 'fabric', c: r.pick([[0.35, 0.12, 0.05], [0.12, 0.2, 0.22]]), ...I }); k.rbox(x, dy + 0.66, 1.72, 0.56, 0.2, 0.34, 0.1, { puff: 0.2 });
  }
  k.use({ l: 'signC', c: [0.5, 0.5, 0.5], ...I }); k.at([0, dy + 0.012, -0.72], [-Math.PI / 2, 0, 0], () => k.picture(SIGN.rug, 2.3, 1.25));
  k.use({ l: 'log', c: [0.4, 0.29, 0.17], ...I }); k.cyl([-1.15, dy, 0.6], [-1.15, dy + 0.42, 0.6], 0.17, 0.17, { cap: 'end' }); lampAt(k, -1.15, dy + 0.42, 0.6, 0.9);
  lampAt(k, 1.5, dy, -0.4, 0.8);
  k.use({ l: 'paint', c: [0.8, 0.8, 0.82], r: 0.12, m: 1, ...I, e: 0.02 }); k.ball(0.75, dy + 1.72, 0.1, 0.17, { seg: k.n(14, 8), rings: k.n(9, 5) });
  k.tube([[0.75, dy + 1.88, 0.1], [0.75, dy + 2.2, 0.1]], 0.004, { seg: 4 });
  for (const [x, z] of [[1.65, -2.55], [-1.65, -2.55]]) {
    k.use({ l: 'paint', c: [0.35, 0.15, 0.08], r: 0.9 });
    k.lathe([[0, 0], [0.13, 0], [0.18, 0.28], [0.2, 0.3], [0.17, 0.31], [0.15, 0.26], [0, 0.26]], { at: [x, dy, z], seg: k.n(14, 7) });
    if (k.hi) for (let i = 0; i < 3; i++) {
      const q = k.cut;
      q.at([x, dy + 0.5, z], (i / 3) * Math.PI, () => { q.use({ l: 'cut', c: [0.5, 0.5, 0.5], r: 0.9, tr: 0.5, flex: 0.1 }); q.picture(SIGN.fern, 0.55, 0.62); });
    }
  }
  return { box: [R, h / 2, R], mass: 80, deck: dy + 0.02 };
}

export function picnicTable(k) {
  k.use(GREY); for (let i = 0; i < 5; i++) k.box(-0.3 + i * 0.15, 0.75, 0, 0.138, 0.04, 1.85, { bevel: 0.008, ends: true });
  for (const s of [-1, 1]) { for (const x of [0.62, 0.77]) k.box(s * x, 0.44, 0, 0.138, 0.04, 1.85, { bevel: 0.008, ends: true }); }
  for (const z of [-0.68, 0.68]) {
    k.mirror(() => k.beam([0.62, 0, z], [0.22, 0.735, z], 0.04, 0.09, { bevel: 0.006 })); k.box(0, 0.4, z + 0.04, 1.7, 0.09, 0.04, { bevel: 0.006 });
    k.box(0, 0.69, z + 0.04, 0.7, 0.08, 0.04, {}); k.beam([0, 0.42, z], [0, 0.71, z * 0.35], 0.04, 0.08);
  }
  return { box: [0.84, 0.39, 0.93], mass: 45 };
}
/** What a table collects over a weekend. */
export function tableClutter(k) {
  const y = 0.77; k.use(paint([0.6, 0.05, 0.04], 0.35));
  k.lathe([[0, 0], [0.03, 0], [0.034, 0.12], [0.014, 0.16], [0.014, 0.19], [0, 0.19]], { at: [0.1, y, -0.5], seg: 10 }); k.use(paint([0.75, 0.5, 0.05], 0.35));
  k.lathe([[0, 0], [0.028, 0], [0.03, 0.12], [0.012, 0.16], [0, 0.19]], { at: [0.2, y, -0.46], seg: 10 }); k.use(paint([0.75, 0.74, 0.7], 0.5));
  for (const [x, z] of [[-0.2, -0.3], [0.18, 0.12], [-0.15, 0.55]])
    k.lathe([[0, 0.006], [0.075, 0.004], [0.115, 0.018], [0.115, 0.022], [0.07, 0.01], [0, 0.01]], { at: [x, y, z], seg: 14 });
  k.use(paint([0.05, 0.16, 0.24], 0.3));
  for (const [x, z] of [[-0.05, 0.3], [0.25, -0.12]]) k.lathe([[0, 0], [0.038, 0], [0.042, 0.085], [0.037, 0.085], [0.034, 0.01], [0, 0.01]], { at: [x, y, z], seg: 12 });
  k.use({ l: 'fabric', c: [0.55, 0.2, 0.05] }); k.rbox(0.02, y + 0.03, 0.72, 0.24, 0.06, 0.16, 0.025);
  k.at([-0.22, y + 0.002, 0.05], [-Math.PI / 2, 0, 0.5], () => { k.use(paint([0.5, 0.5, 0.5], 0.8)); k.picture(SIGN.topo, 0.36, 0.36); }); return { mass: 1 };
}

/** Folding aluminium lawn chair with webbing in the instance colour. */
export function lawnChair(k) {
  k.use(ALU); const T = 0.0125, s = k.n(7, 4);
  k.mirror(() => {
    k.tube(curve([[0.27, 0.0, 0.3], [0.27, 0.36, -0.22], [0.27, 0.4, -0.27]], k.n(3, 1)), T, { seg: s }); k.tube([[0.27, 0.0, -0.3], [0.27, 0.41, 0.2]], T, { seg: s });
    k.tube(curve([[0.255, 0.39, -0.26], [0.255, 0.4, 0.16], [0.255, 0.55, 0.27], [0.255, 0.93, 0.42]], k.n(3, 1)), T, { seg: s });
    k.tube([[0.285, 0.4, -0.22], [0.29, 0.62, -0.2], [0.29, 0.63, 0.26]], T * 0.9, { seg: s }); k.use(paint([0.35, 0.33, 0.28], 0.5));
    k.rbox(0.29, 0.64, 0.0, 0.05, 0.025, 0.4, 0.01, { seg: 1 }); k.use(ALU);
  });
  for (const [y, z] of [[0.0, 0.3], [0.0, -0.3], [0.39, -0.26], [0.93, 0.42]]) k.tube([[-0.265, y + T, z], [0.265, y + T, z]], T, { seg: s });
  k.use({ l: 'web', c: [1, 1, 1], tint: 1, r: 0.8, tr: 0.35, j: 0 });
  k.grid(k.n(6, 2), k.n(5, 2), (u, v) => [(u - 0.5) * 0.5, 0.4 - 0.05 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI) + 0.006, lerp(-0.25, 0.17, v)],
    { two: 0.006, flip: true });
  k.grid(k.n(6, 2), k.n(5, 2), (u, v) => [(u - 0.5) * 0.5, lerp(0.45, 0.91, v), lerp(0.215, 0.41, v) + 0.03 * Math.sin(v * Math.PI)], { two: 0.006, flip: true });
  if (k.hi) { k.use(DARK); for (const x of [-0.27, 0.27]) for (const z of [-0.3, 0.3]) k.ball(x, 0.012, z, 0.017, { seg: 6, rings: 4 }); }
  return { box: [0.3, 0.46, 0.34], mass: 4 };
}
/** Coolbox: tinted tub, white lid. */
export function cooler(k) {
  k.use(TINT, { r: 0.4, g: 0.12 }); k.rbox(0, 0.17, 0, 0.62, 0.34, 0.38, 0.035); k.use(paint([0.74, 0.73, 0.69], 0.42, { g: 0.1 }));
  k.rbox(0, 0.375, 0, 0.65, 0.085, 0.41, 0.028);
  if (k.hi) {
    k.rbox(0, 0.42, 0, 0.5, 0.02, 0.27, 0.01, { seg: 1 }); k.use(paint([0.6, 0.6, 0.57], 0.45));
    for (const s of [-1, 1]) k.tube([[s * 0.32, 0.3, -0.1], [s * 0.35, 0.24, -0.09], [s * 0.35, 0.24, 0.09], [s * 0.32, 0.3, 0.1]], 0.012, { seg: 6 });
    k.box(0, 0.335, -0.205, 0.07, 0.09, 0.015, { bevel: 0.006 }); k.cyl([0.24, 0.06, -0.19], [0.24, 0.06, -0.215], 0.018, 0.015, { seg: 8 });
  }
  return { box: [0.32, 0.21, 0.2], mass: 14 };
}

/** Folding kitchen: burner stove, skillet with breakfast, too many utensils. */
export function kitchen(k) {
  k.use(ALU);
  k.mirror(() => {
    k.beam([0.62, 0, -0.26], [0.5, 0.78, 0.22], 0.022, 0.022); k.beam([0.62, 0, 0.26], [0.5, 0.78, -0.22], 0.022, 0.022); k.box(0.62, 0.02, 0, 0.022, 0.022, 0.56, {});
  });
  k.use({ ...PINE, c: [0.44, 0.33, 0.2] });
  for (let i = 0; i < k.n(7, 3); i++) {
    const n = k.n(7, 3); k.box(0, 0.79, -0.27 + (0.54 * (i + 0.5)) / n, 1.36, 0.022, 0.54 / n - 0.008, { grain: 'x', bevel: 0.004, ends: true });
  }
  const y = 0.802;
  k.use(paint([0.035, 0.10, 0.06], 0.35, { g: 0.15 })); k.rbox(0.28, y + 0.05, 0, 0.58, 0.1, 0.34, 0.015, { seg: 1 });
  k.at([0.28, y + 0.1, 0.17], [-0.25, 0, 0], () => k.box(0, 0.16, 0, 0.58, 0.32, 0.015, { bevel: 0.004 }));
  for (const s of [-1, 1]) k.box(0.28 + s * 0.3, y + 0.2, 0.05, 0.012, 0.2, 0.22, {}); k.use(IRON);
  for (const x of [0.14, 0.42]) {
    k.cyl([x, y + 0.095, 0], [x, y + 0.112, 0], 0.055, 0.05, { seg: k.n(12, 6) });
    if (k.hi) for (let i = 0; i < 4; i++) k.at([x, y + 0.12, 0], (i * Math.PI) / 4, () => k.box(0, 0, 0, 0.22, 0.008, 0.008, {}));
  }
  k.use(paint([0.022, 0.021, 0.02], 0.42));
  k.lathe([[0, 0], [0.105, 0], [0.135, 0.04], [0.13, 0.04], [0.1, 0.008], [0, 0.008]], { at: [0.42, y + 0.125, 0], seg: k.n(18, 8) });
  k.beam([0.42, y + 0.155, -0.13], [0.36, y + 0.18, -0.33], 0.025, 0.012, { bevel: 0.004 }); k.use(paint([0.85, 0.83, 0.76], 0.35));
  k.ball(0.4, y + 0.137, 0.03, [0.045, 0.008, 0.04], { seg: 9, rings: 4 }); k.ball(0.46, y + 0.137, -0.03, [0.042, 0.008, 0.04], { seg: 9, rings: 4 });
  k.use(paint([0.8, 0.36, 0.02], 0.3)); k.ball(0.4, y + 0.143, 0.03, 0.013, { seg: 7, rings: 4 }); k.ball(0.46, y + 0.143, -0.03, 0.013, { seg: 7, rings: 4 });
  k.use(paint([0.1, 0.17, 0.3], 0.25, { g: 0.1 }));
  k.lathe([[0, 0], [0.085, 0], [0.09, 0.12], [0.086, 0.12], [0.08, 0.01], [0, 0.01]], { at: [0.14, y + 0.125, 0], seg: k.n(16, 8) });
  k.lathe([[0.092, 0], [0.05, 0.02], [0.012, 0.03], [0.014, 0.05], [0, 0.052]], { at: [0.14, y + 0.245, 0], seg: k.n(14, 7) });
  k.use(paint([0.75, 0.74, 0.7], 0.95)); k.cyl([-0.52, y, 0.12], [-0.52, y + 0.26, 0.12], 0.055, 0.055, { seg: k.n(12, 6) }); k.use({ ...PINE, c: [0.3, 0.17, 0.08] });
  k.box(-0.22, y + 0.012, -0.08, 0.34, 0.022, 0.22, { bevel: 0.005 }); k.use(paint([0.5, 0.04, 0.02], 0.4));
  for (let i = 0; i < k.n(4, 1); i++) k.ball(-0.3 + i * 0.05, y + 0.04, -0.06 + (i % 2) * 0.05, [0.02, 0.02, 0.02], { seg: 7, rings: 5 });
  k.use(paint([0.42, 0.26, 0.1], 0.8)); k.rbox(-0.16, y + 0.065, -0.1, 0.1, 0.09, 0.16, 0.035, { seg: k.n(2, 1) }); lampAt(k, -0.38, y, 0.14);
  if (k.hi) {
    k.use(ALU); for (let i = 0; i < 4; i++) k.tube([[-0.58 + i * 0.03, y + 0.02, -0.16], [-0.6 + i * 0.035, y + 0.25, -0.18 + i * 0.01]], 0.005, { seg: 4 });
    k.use(paint([0.6, 0.12, 0.05], 0.4)); k.lathe([[0, 0], [0.05, 0], [0.05, 0.14], [0.045, 0.14], [0.045, 0.01], [0, 0.01]], { at: [-0.56, y, -0.17], seg: 12 });
    k.use(paint([0.65, 0.64, 0.6], 0.4));
  }
  k.rbox(0.15, 0.17, 0.05, 0.4, 0.32, 0.3, 0.02, { seg: 1 }); k.use(paint([0.09, 0.2, 0.32], 0.55)); k.rbox(-0.36, 0.15, 0.02, 0.24, 0.3, 0.24, 0.05, { seg: k.n(2, 1) });
  return { box: [0.68, 0.48, 0.28], mass: 24 };
}
/** Kettle barbecue, lid a little open. */
export function grill(k) {
  k.use(paint([0.028, 0.027, 0.027], 0.22, { g: 0.1 })); const s = k.n(22, 10);
  k.lathe([[0, 0.52], [0.12, 0.535], [0.24, 0.62], [0.285, 0.75], [0.29, 0.765]], { seg: s });
  k.at([0.035, 0.78, 0], [0, 0, -0.13], () => k.lathe([[0.295, 0], [0.29, 0.02], [0.25, 0.14], [0.13, 0.215], [0, 0.23]], { seg: s }));
  k.use({ ...PINE, c: [0.25, 0.13, 0.06] }); k.cyl([-0.02, 1.05, 0], [0.09, 1.04, 0], 0.013, 0.013, { seg: 7 }); k.use(ALU);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5; k.cyl([Math.cos(a) * 0.16, 0.56, Math.sin(a) * 0.16], [Math.cos(a) * 0.34, 0.02, Math.sin(a) * 0.34], 0.011, 0.011, { seg: 6 });
  }
  k.lathe([[0.02, 0.36], [0.17, 0.37], [0.18, 0.385]], { seg: s }); k.use(DARK);
  for (let i = 1; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.at([Math.cos(a) * 0.34, 0.08, Math.sin(a) * 0.34], [0, -a, 0],
      () => k.at([0, 0, 0], [Math.PI / 2, 0, 0], () => k.lathe([[0.02, -0.02], [0.08, -0.02], [0.08, 0.02], [0.02, 0.02]], { seg: k.n(12, 6) })));
  }
  k.use({ l: 'paint', c: [1, 0.25, 0.04], e: 0.35, r: 0.9, j: 0 }); k.lathe([[0.284, 0.757], [0.29, 0.772]], { seg: s }); return { box: [0.3, 0.5, 0.3], mass: 9 };
}

/** Ring of stones with burnt logs. The flames are drawn elsewhere. o.cold = nobody home, o.kicked = after a moose has been through it, coming from +Z. */
export function* fireRing(k, o = {}) {
  const r = k.r, K = o.kicked; k.use({ l: 'ground', c: [0.09, 0.085, 0.08], r: 1, j: 0 });
  k.grid(k.n(14, 8), 3, (u, v) => {
    const a = u * TAU, q = v * 0.62, z = Math.sin(a) * q; return [Math.cos(a) * q, 0.05 * (1 - v) * (K ? 0.4 : 1) + 0.012, K && z < 0 ? z * 2.3 : z];
  }, { wrap: true, flip: true });
  for (let i = 0; i < 11; i++) {
    yield; const a = (i / 11) * TAU + r.range(-0.1, 0.1), s = r.range(0.13, 0.19), q = 0.6 + r.range(-0.03, 0.04), x = Math.cos(a) * q, z = Math.sin(a) * q,
      go = K ? r.range(0.05, 1) ** 1.6 * (Math.abs(x) < 0.45 ? 1.5 : 0.35) : 0;
    k.use(STONE, { c: r.pick([[0.34, 0.33, 0.32], [0.42, 0.38, 0.33], [0.26, 0.26, 0.27]]) }); const from = k.nv;
    k.at([x * (1 + go * 0.5), s * 0.45, z - go], a + go * 4, () => k.rock(0, 0, 0, [s * r.range(0.95, 1.3), s * r.range(0.75, 0.95), s], i + 3));
    k.paint(from, (x, y, z, nx, ny, nz, c) => { const soot = smooth(0.62, 0.48, Math.hypot(x, z)) * 0.8; for (let j = 0; j < 3; j++) c.c[j] *= 1 - soot; });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3, X = r.range(-0.55, 0.55), Z = -0.25 - i * 0.24, w = r.range(0, 3),
      A = K ? [X + Math.cos(w) * 0.2, 0.05, Z + Math.sin(w) * 0.2] : [Math.cos(a) * 0.4, 0.07, Math.sin(a) * 0.4],
      B = K ? [X - Math.cos(w) * 0.2, 0.06, Z - Math.sin(w) * 0.2] : [Math.cos(a) * 0.04, o.cold ? 0.16 : 0.3, Math.sin(a) * 0.04];
    k.use({ l: 'bark', c: [0.05, 0.043, 0.038], r: 1 }); const from = k.nv; k.tube([A, B], 0.045, { seg: k.n(8, 5), cap: 'end' });
    k.paint(from, (x, y, z, nx, ny, nz, c) => {
      const t = K ? smooth(0.0, 0.18, Math.hypot(x - B[0], z - B[2])) : smooth(0.22, 0.42, Math.hypot(x, z));
      c.c = [lerp(0.018, 0.13, t), lerp(0.016, 0.095, t), lerp(0.015, 0.065, t)];
    });
  }
  if (!o.cold) for (let i = 0; i < k.n(K ? 26 : 16, 5); i++) {
    const a = r.range(0, TAU), q = r.range(0.02, 0.2), s = r.range(0.016, 0.034), go = K ? r.range(0, 1.4) : 0;
    k.use({ l: 'rock', c: [0.9, 0.12, 0.01], r: 1, e: r.range(0.03, 0.13) });
    k.ball(Math.cos(a) * q * (1 + go * 1.6), (K ? 0.02 : 0.055) + s * 0.4, Math.sin(a) * q - go, [s, s * 0.75, s], { seg: 6, rings: 4 });
  }
  if (o.grate !== false) {
    k.use(IRON);
    k.at(K ? [0.55, -0.3, -0.75] : [0, 0, 0], K ? 0.6 : 0, () => {
      for (let i = -3; i <= 3; i++) k.tube([[i * 0.075, 0.36, -0.3], [i * 0.075, 0.36, 0.3]], 0.006, { seg: 4 });
      for (const z of [-0.3, 0.3]) {
        k.tube([[-0.26, 0.36, z], [0.26, 0.36, z]], 0.008, { seg: 4 }); if (K) continue; k.tube([[-0.26, 0.36, z], [-0.3, 0.0, z * 1.1]], 0.008, { seg: 4 });
        k.tube([[0.26, 0.36, z], [0.3, 0.0, z * 1.1]], 0.008, { seg: 4 });
      }
    });
  }
  return { box: [0.7, 0.15, 0.7], mass: 200 };
}
export function sitLog(k, o = {}) {
  const L = o.L ?? 1.7, R = o.R ?? 0.21; k.use({ l: 'bark', c: [0.19, 0.145, 0.105], r: 0.96, s: 1.5 });
  k.tube([[-L / 2, R * 0.92, 0], [-L * 0.1, R * 0.95, 0.02], [L / 2, R * 0.92, -0.01]], (t) => R * (1 + 0.04 * Math.sin(t * 9)),
    { seg: k.n(16, 8), cap: 'end', ao: () => 1 });
  k.use({ l: 'log', c: [0.4, 0.3, 0.19] }); k.box(0, R * 1.86, 0, L * 0.94, 0.02, R * 1.05, { grain: 'x', skip: '-y' }); return { box: [L / 2, R, R], mass: 90 };
}

/** Steel food locker the bears have given up on. */
export function bearBin(k) {
  k.use(paint([0.12, 0.17, 0.10], 0.55, { g: 0.2 }));
  k.at([0, 0, 0], [0, Math.PI / 2, 0], () => k.extrude([[-0.36, 0.1], [0.36, 0.1], [0.36, 1.12], [-0.12, 1.2], [-0.36, 0.95]], 1.02, { bevel: 0.015 }));
  k.use(paint([0.10, 0.145, 0.085], 0.5, { g: 0.12 })); k.mirror(() => k.box(0.255, 0.55, -0.368, 0.46, 0.74, 0.018, { bevel: 0.006 })); k.use(IRON);
  for (const x of [-0.06, 0.06]) k.box(x, 0.6, -0.385, 0.03, 0.14, 0.03, { bevel: 0.006 }); for (const x of [-0.42, 0.42]) k.box(x, 0.05, 0, 0.1, 0.1, 0.6, {});
  k.at([0.26, 0.72, -0.379], [0, Math.PI, 0], () => { k.use(paint([0.5, 0.5, 0.5], 0.5)); k.picture(SIGN.bear, 0.24, 0.24); });
  return { box: [0.52, 0.6, 0.38], mass: 110 };
}
/** Roofed notice board. */
export function infoBoard(k) {
  k.use({ l: 'log', c: [0.27, 0.19, 0.12] }); for (const x of [-0.95, 0.95]) k.cyl([x, -0.1, 0], [x, 2.15, 0], 0.075, 0.07, { cap: 'end' });
  k.use({ ...PINE, c: [0.3, 0.2, 0.12] }); for (const y of [0.92, 2.0]) k.box(0, y, 0, 1.9, 0.1, 0.08, { bevel: 0.008 }); k.box(0, 1.46, 0.03, 1.8, 1.0, 0.03, {});
  k.at([0, 1.46, -0.012], [0, Math.PI, 0], () => { k.use(paint([0.5, 0.5, 0.5], 0.9, { in: 0.6 })); k.picture(SIGN.board, 1.76, 0.98); });
  k.use({ l: 'shingle', c: [0.24, 0.2, 0.15] });
  for (const s of [-1, 1]) k.grid(k.n(2, 1), 1, (u, v) => [lerp(-1.25, 1.25, u), lerp(2.18, 2.52, v), s * lerp(0.42, 0, v)], { two: 0.04, flip: s > 0 }); k.use(GREY);
  for (const x of [-1.2, 1.2]) for (const z of [-0.4, 0.4]) k.beam([x, 2.14, z], [x, 2.48, 0], 0.03, 0.09); return { box: [1.05, 1.25, 0.15], mass: 70 };
}

/** Blue plastic cabin. The door is a separate shape so it can swing. */
const PB = [0.018, 0.13, 0.33];
export function potty(k) {
  const W = 0.56, H = 2.12; k.use(paint(PB, 0.42, { g: 0.14, in: 0 })); const rib = (n, fn) => { for (let i = 0; i < k.n(n, 0); i++) fn(i); }; const from = k.nv;
  for (const s of [-1, 1]) k.box(s * W, H / 2 + 0.06, 0, 0.04, H, 1.1, { bevel: 0.012 }); k.box(0, H / 2 + 0.06, 0.55, 1.12, H, 0.04, { bevel: 0.012 });
  rib(6, (i) => { for (const s of [-1, 1]) k.box(s * (W + 0.028), 0.95, -0.42 + i * 0.168, 0.02, 1.3, 0.05, { bevel: 0.008 }); });
  rib(6, (i) => k.box(-0.42 + i * 0.168, 1.0, 0.576, 0.05, 1.4, 0.02, { bevel: 0.008 }));
  for (const s of [-1, 1]) k.box(s * 0.505, H / 2 + 0.06, -0.55, 0.13, H, 0.05, { bevel: 0.012 }); k.box(0, 2.1, -0.55, 1.0, 0.16, 0.05, { bevel: 0.01 });
  k.use(paint([0.05, 0.055, 0.06], 0.8, { in: 1 })); k.box(0, 0.12, 0, 1.08, 0.04, 1.06, {}); k.use(paint([0.03, 0.09, 0.2], 0.6, { in: 1 }));
  k.box(0, 0.36, 0.3, 1.06, 0.46, 0.46, { bevel: 0.02 }); k.use(paint([0.012, 0.013, 0.015], 0.4, { in: 1 }));
  k.lathe([[0, 0], [0.13, 0], [0.18, 0.012], [0.19, 0.03], [0.14, 0.035], [0.12, 0.012]], { at: [0, 0.59, 0.27], seg: k.n(16, 8) });
  k.at([0, 0.61, 0.46], [0.25, 0, 0], () => k.rbox(0, 0.19, 0, 0.36, 0.4, 0.03, 0.06, { seg: k.n(2, 1) })); k.use(paint([0.8, 0.79, 0.75], 0.95, { in: 1 }));
  k.cyl([0.42, 0.92, 0.08], [0.52, 0.92, 0.08], 0.055, 0.055, { seg: k.n(12, 6) });
  k.use(paint([0.62, 0.64, 0.62], 0.5, { g: 0.12, tr: 0.6 }));
  k.grid(k.n(8, 4), k.n(6, 2), (u, v) => {
    const x = (u - 0.5) * 1.24, z = (v - 0.5) * 1.24, e = Math.min(1, 4.2 * Math.min(0.5 - Math.abs(u - 0.5), 0.5 - Math.abs(v - 0.5)));
    return [x, 2.2 + 0.13 * Math.sqrt(e), z];
  }, { flip: true });
  k.box(0, 2.19, 0, 1.24, 0.05, 1.24, { bevel: 0.012 }); k.use(paint([0.09, 0.09, 0.095], 0.8, { g: 0.5 }));
  for (const x of [-0.42, 0.42]) k.box(x, 0.04, 0, 0.16, 0.09, 1.25, { bevel: 0.01 }); k.use(paint([0.06, 0.065, 0.07], 0.5));
  k.cyl([0.42, 2.2, 0.42], [0.42, 2.55, 0.42], 0.045, 0.045, { seg: k.n(9, 5) });
  k.paint(from, (x, y, z, nx, ny, nz, c) => { c.g = Math.max(c.g, 0.55 * smooth(0.5, 0.05, y)); }); return { box: [0.58, 1.14, 0.6], mass: 95 };
}
/** Hinge at the origin, door runs toward +X. */
export function pottyDoor(k) {
  k.use(paint(PB, 0.4, { g: 0.12 })); k.box(0.44, 1.02, 0, 0.88, 1.88, 0.035, { bevel: 0.01 });
  if (k.hi) {
    for (const y of [0.42, 1.0, 1.58]) { k.use(paint([0.014, 0.10, 0.27], 0.45)); k.rbox(0.44, y, -0.02, 0.7, 0.44, 0.02, 0.01, { seg: 1 }); }
    k.use(paint([0.5, 0.5, 0.5], 0.5)); k.at([0.44, 1.58, -0.0315], [0, Math.PI, 0], () => k.picture(SIGN.potty, 0.36, 0.24));
    k.at([0.78, 1.0, -0.033], [0, Math.PI, 0], () => k.picture(SIGN.latch, 0.1, 0.1)); k.use(DARK);
    for (const y of [0.3, 1.7]) k.cyl([0, y, -0.02], [0, y + 0.12, -0.02], 0.014, 0.014, { seg: 6 }); k.box(0.74, 1.0, 0.03, 0.04, 0.12, 0.03, { bevel: 0.006 });
  }
  return { box: [0.44, 0.95, 0.03], mass: 8 };
}

export function volleyNet(k, o = {}) {
  const L = o.L ?? 3.6;
  for (const x of [-L, L]) {
    k.use(paint([0.55, 0.42, 0.08], 0.5, { g: 0.15 })); k.cyl([x, -0.1, 0], [x, 2.45, 0], 0.032, 0.03, { seg: k.n(9, 5) });
    guy(k, [x, 2.4, 0], [x + Math.sign(x) * 1.3, 0.01, 0.7]); guy(k, [x, 2.4, 0], [x + Math.sign(x) * 1.3, 0.01, -0.7]);
  }
  k.use({ l: 'canvas', c: [0.7, 0.68, 0.6], tr: 0.4 }); const top = (x) => 2.36 - 0.07 * (1 - (x / L) ** 2), S = k.n(16, 6);
  for (const [d, h] of [[0, 0.06], [0.92, 0.04]]) k.grid(S, 1, (u, v) => {
    const x = lerp(-L, L, u); return [x, top(x) - d - v * h, 0.02 * Math.sin(u * 7)];
  }, { two: 0.006, flip: false });
  const q = k.cut; q.use({ l: 'cut', c: [0.5, 0.5, 0.5], r: 0.9, flex: 0.06, j: 0 }); const R = SIGN.net, n = 8;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-L, L, i / n), x1 = lerp(-L, L, (i + 1) / n), b = q.nv, u = (a) => (R[1] + 1 + a * (R[3] - 2)) / 512,
      w = (a) => 1 - (R[2] + 1 + a * (R[4] - 2)) / 512;
    for (const [x, t] of [[x0, 0], [x1, 0], [x1, 1], [x0, 1]])
      q.vert(x, top(x) - 0.03 - (1 - t) * 0.9, 0.02 * Math.sin((x / L + 1) * 3.5), 0, 0, 1, u(x === x0 ? 0 : 1), w(1 - t));
    q.quad(b, b + 1, b + 2, b + 3);
  }
  return { box: [L, 1.2, 0.1], mass: 14 };
}

/** Washing line: a towel, a checked shirt, odd socks, one red union suit and the trousers. The rope sags between (-L,0) and (L,0). */
export function clothesLine(k, o = {}) {
  const L = o.L ?? 2.6, H = 1.95;
  for (const x of [-L, L]) {
    k.use({ l: 'log', c: [0.36, 0.27, 0.17] }); k.cyl([x, -0.1, 0], [x, H + 0.12, 0], 0.04, 0.034, { cap: 'end', seg: k.n(9, 5) });
    guy(k, [x, H, 0], [x + Math.sign(x) * 0.9, 0.01, 0]);
  }
  const line = (x) => H - 0.2 * (1 - (x / L) ** 2); k.use(ROPE, { c: [0.75, 0.74, 0.7] });
  k.tube([...Array(k.n(17, 7))].map((_, i, q) => { const x = lerp(-L, L, i / (q.length - 1)); return [x, line(x), 0]; }), 0.005, { seg: 4 });
  const hang = (x, w, poly, m, d = 0.012) => {
    k.use({ l: 'canvas', r: 0.95, tr: 0.6, flex: 0.12, ...m }); k.at([x, line(x), 0.005], 0, () => k.extrude(poly.map(([a, b]) => [a * w, b * w]), d, { bevel: 0.004 }));
    if (k.hi) { k.use(PINE); for (const s of [-0.38, 0.38]) k.box(x + s * w, line(x) + 0.008, 0, 0.012, 0.075, 0.018, {}); }
  };
  hang(-2.0, 0.62, [[-0.5, 0], [0.5, 0], [0.5, -1.55], [0.2, -1.6], [-0.2, -1.56], [-0.5, -1.6]], { c: [0.12, 0.2, 0.25] });
  hang(-1.2, 0.6, [[-0.4, 0], [-0.15, -0.05], [0.15, -0.05], [0.4, 0], [0.72, -0.5], [0.62, -0.62], [0.42, -0.4], [0.43, -1.2], [-0.43, -1.2], [-0.42, -0.4],
    [-0.62, -0.62], [-0.72, -0.5]], { l: 'web', c: [0.34, 0.06, 0.05], s: 0.7 });
  hang(1.05, 0.52, [[-0.42, 0], [0.42, 0], [0.62, -0.75], [0.5, -0.78], [0.38, -0.4], [0.36, -1.0], [0.42, -2.05], [0.12, -2.05], [0.02, -1.15], [-0.1, -2.02],
    [-0.4, -2.04], [-0.36, -1.0], [-0.38, -0.4], [-0.5, -0.8], [-0.62, -0.77]], { l: 'fabric', c: [0.34, 0.05, 0.035], s: 0.6 });
  if (!o.robbed) hang(0.15, 0.5, [[-0.4, 0], [0.4, 0], [0.44, -0.5], [0.42, -1.95], [0.12, -1.95], [0.02, -0.62], [-0.08, -1.92], [-0.38, -1.94], [-0.44, -0.5]],
    { c: [0.09, 0.12, 0.2], tr: 0.3 });
  for (const [x, c] of [[1.72, [0.7, 0.68, 0.6]], [1.92, [0.5, 0.35, 0.05]], [2.12, [0.7, 0.68, 0.6]]])
    hang(x, 0.16, [[-0.35, 0], [0.35, 0], [0.32, -1.3], [0.9, -1.75], [0.75, -2.1], [-0.05, -1.95], [-0.35, -1.6]], { l: 'fabric', c }, 0.02);
  return { box: [L, 1, 0.1], mass: 8 };
}
/** A wire along o.pts (local metres), sagging in between: its points, and those of them that carry a bulb. */
export function strung(o) {
  const P = [], at = [];
  for (let i = 0; i < o.pts.length - 1; i++) { const c = catenary(o.pts[i], o.pts[i + 1], o.sag ?? 0.28, o.per ?? 8); if (i) c.shift(); P.push(...c); } let d = 0;
  for (let i = 1; i < P.length - 1; i++) if ((d += v3.dist(P[i], P[i - 1])) >= (o.gap ?? 0.3)) { d = 0; at.push(P[i]); } return { P, at };
}
/** A string of bulbs, see strung(). o.cols = their colours, o.R = their size. */
export function bulbs(k, o) {
  const { P, at } = strung(o), cols = o.cols || [[1, 0.62, 0.25]], R = o.R ?? 0.024; k.use(paint([0.018, 0.022, 0.018], 0.6));
  k.tube(P, 0.006, { seg: k.n(5, 3), cap: '' });
  for (const [j, p] of at.entries()) {
    if (k.hi) { k.use(paint([0.02, 0.025, 0.02], 0.5)); k.cyl([p[0], p[1], p[2]], [p[0], p[1] - 0.045, p[2]], 0.012, 0.014, { seg: 5 }); }
    k.use({ l: 'paint', c: cols[j % cols.length], r: 0.2, e: 1, j: 0 }); k.ball(p[0], p[1] - 0.068, p[2], [R, R * 1.35, R], { seg: k.n(10, 4), rings: k.n(6, 3) });
  }
  return { path: P, mass: 2 };
}
export function paperLantern(k) {
  k.use({ l: 'canvas', c: [1, 1, 1], tint: 1, r: 0.95, e: 0.11, tr: 0.8, j: 0 }); const n = k.n(26, 8);
  k.lathe([...Array(n + 1)].map((_, i) => {
    const a = (i / n) * Math.PI, rib = 1 + 0.018 * Math.cos(i * Math.PI); return [Math.max(0.045, Math.sin(a) * 0.2 * rib), -0.2 - Math.cos(a) * 0.17];
  }), { seg: k.n(18, 9) });
  k.use(DARK); k.lathe([[0.046, -0.035], [0.05, -0.02], [0.046, -0.015]], { seg: 10 }); k.tube([[0, 0, 0], [0, -0.03, 0]], 0.003, { seg: 3 }); return { mass: 0.3 };
}
/** Hammock between two points 2L apart; o.stand gives it posts. */
export function hammock(k, o = {}) {
  const L = o.L ?? 1.7, H = 1.45;
  if (o.stand !== false) {
    k.use({ l: 'log', c: [0.33, 0.24, 0.15] });
    for (const s of [-1, 1]) {
      k.cyl([s * L, -0.1, 0], [s * (L + 0.14), H + 0.2, 0], 0.055, 0.05, { cap: 'end' });
      k.cyl([s * (L + 0.75), 0, 0], [s * (L + 0.1), H * 0.8, 0], 0.04, 0.036, { cap: 'end', seg: k.n(8, 5) });
    }
  }
  const end = 1.05, y = (x) => 0.52 + 0.42 * (x / end) ** 2; const cloth = { l: 'canvas', c: [1, 1, 1], tint: 1, r: 0.95, tr: 0.6, j: 0, flex: 0.03 };
  k.bands(k.n(8, 4), 'v', k.n(16, 8), 1, (u, v) => {
    const x = lerp(-end, end, u), t = v * 2 - 1, w = 0.42 * (1 - 0.45 * (x / end) ** 4); return [x, y(x) + 0.2 * t * t * (1 - 0.3 * (x / end) ** 2), t * w];
  }, [cloth, { ...cloth, c: [0.62, 0.55, 0.4], tint: 0 }], { two: 0.008, flip: true });
  k.use(ROPE);
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) k.tube([[s * end, y(end) + 0.2 * (i / 2) ** 2 * 0.7, i * 0.115], [s * (L - 0.05), H - 0.05, 0]], 0.005, { seg: 3, cap: '' });
    k.tube([[s * (L - 0.05), H - 0.05, 0], [s * (L + 0.1), H + 0.02, 0]], 0.012, { seg: 5 });
  }
  return { box: [L, 0.75, 0.42], mass: 6 };
}
/** Split firewood, stacked: wedges alternately bark up and bark down, so the rows lock together. */
export function* woodStack(k, o = {}) {
  const n = o.n ?? 13, rows = o.rows ?? 7, r = k.r, L = o.L ?? 0.42, w = 0.092, h = 0.112, W = (n + 1) * w * 0.5;
  k.use({ l: 'bark', c: [0.05, 0.04, 0.03], r: 1, in: 0.5 }); k.box(0, (rows * h) / 2, 0, W * 2 - 0.12, rows * h - 0.03, L - 0.09, {});
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    if (!i) yield; const up = (i + j) % 2 ? 1 : -1, x = (i - (n - 1) / 2) * w + r.range(-0.006, 0.006), y = 0.012 + (j + 0.5) * h + r.range(-0.004, 0.004),
      a = w * 0.93 * r.range(0.86, 1), b = h * 0.47, e = r.range(-0.035, 0.035), T = [[-a, -b * up], [a, -b * up], [0.012 * up, b * up]],
      P = [...T.map(([p, q]) => [x + p, y + q, e - L / 2]), ...T.map(([p, q]) => [x + p, y + q, e + L / 2])];
    k.use({ l: 'end', c: [r.range(0.42, 0.55), r.range(0.3, 0.37), r.range(0.16, 0.2)], in: 0.3 }); const c = [r.range(0.2, 0.8), r.range(0.2, 0.8)];
    k.poly(P, up > 0 ? [[0, 2, 1], [3, 4, 5]] : [[0, 1, 2], [3, 5, 4]], { uv: (p) => [(p[0] - x) * 1.6 + c[0], (p[1] - y) * 1.6 + c[1]] });
    if (!k.hi) continue; const f = (u, v) => (up > 0 ? [u, v, v + 3, u + 3] : [v, u, u + 3, v + 3]); k.use({ l: 'bark', c: [0.2, 0.15, 0.1], s: 1.5 });
    k.poly(P, [f(0, 1)], { uv: (p) => [p[0], p[2]] }); k.use({ l: 'wood', c: [0.42, 0.3, 0.17] }); k.poly(P, [f(1, 2), f(2, 0)], { uv: (p) => [p[1], p[2]] });
  }
  return { box: [W, (rows * h) / 2, L / 2], mass: 60 };
}
