// Things people built and then mostly gave up on. Models face -Z, origin on the ground (or the shoreline, for the dock).
import { v3, curve } from './kit.js';
import { SIGN } from './signs.js';
import { WINDOW, pane } from './vehicles.js';
import { ALU, DARK, IRON, PINE, GREY, ROPE, STONE } from './camp.js';
import { lerp, smooth, noise2 } from '../../core/math.js';

const TAU = Math.PI * 2, { mix } = v3, paint = (c, r = 0.45, o) => ({ l: 'paint', c, r, j: 0.04, ...o });
const LOG = { l: 'log', c: [0.27, 0.165, 0.085], r: 0.82, j: 0.16 }, SHAKE = { l: 'shingle', c: [0.25, 0.205, 0.155], r: 0.94, j: 0.05 },
  BOARD = { l: 'plank', c: [0.27, 0.235, 0.19], r: 0.92 }, TIN = { l: 'galv', c: [0.5, 0.5, 0.5], r: 0.5, m: 0.75, j: 0.05 },
  STEEL = { l: 'paint', c: [0.25, 0.27, 0.27], r: 0.55, m: 0.45, g: 0.22, j: 0.08 }, CONC = { l: 'rock', c: [0.36, 0.35, 0.33], r: 0.95 };

/** A pair of shed moose palms on a board, w metres across, fixed to a wall behind (+Z). */
export function rack(k, x, y, z, w) {
  k.at([x, y, z], 0, () => {
    k.use({ ...PINE, c: [0.24, 0.13, 0.065] }); k.extrude([[-0.1, -0.12], [0.1, -0.12], [0.12, 0.04], [0, 0.12], [-0.12, 0.04]], 0.03, { bevel: 0.008 });
    const s = w / 1.2;
    k.mirror(() => {
      k.use(paint([0.48, 0.38, 0.25], 0.5)); k.tube(curve([[0.03, 0, -0.03], [0.12, 0.0, -0.08], [0.2 * s, 0.03, -0.1]], 3), 0.026, { seg: k.n(8, 5) });
      const P = (u, v) => [lerp(0.17, 0.52, u) * s, (0.02 + 0.2 * v * Math.sin(0.5 + u * 1.9) + 0.09 * u) * s, -0.09 - 0.12 * Math.sin(v * 2.6) * s - 0.05 * u];
      k.grid(k.n(8, 4), k.n(5, 2), P, { two: 0.014, flip: true });
      for (let i = 0; i < 6; i++) {
        const u = 0.08 + i * 0.17, p = P(Math.min(1, u), 1), q = [p[0] + (0.02 + 0.045 * i) * s, p[1] + (0.17 - 0.014 * i) * s, p[2] - 0.05 * s];
        k.tube([mix(p, P(Math.min(1, u), 0.7), 0.6), p, mix(p, q, 0.6), q], (t) => 0.017 * (1 - t * 0.85) + 0.001, { seg: k.n(6, 4) });
      }
      for (let i = 0; i < 2; i++)
        k.tube([[0.16 * s, 0.03, -0.1], [(0.17 + i * 0.07) * s, 0.0, -0.24 * s], [(0.15 + i * 0.1) * s, 0.06, -0.34 * s]], (t) => 0.018 * (1 - t * 0.85), { seg: 5 });
    });
  });
}
/** Round logs from a to b, stacked n high, with gaps left for openings [from, to, y0, y1] in metres along the wall. dry 0..1: how well a roof covers it. */
function logWall(k, a, b, y0, n, R, open = [], dry = 0, over = 0.32) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, at = (t, y) => [a[0] + dx * t, y, a[1] + dz * t];
  for (let i = 0; i < n; i++) {
    const y = y0 + R + i * R * 1.84; let cuts = [[-over + k.r.range(-0.03, 0.03), L + over + k.r.range(-0.03, 0.03)]];
    for (const [f, t, lo, hi] of open) if (y > lo && y < hi) cuts = cuts.flatMap(([p, q]) => (f > p && t < q ? [[p, f], [t, q]] : [[p, q]]));
    for (const [p, q] of cuts) {
      k.use(LOG, { in: dry }); const r = R * k.r.range(0.96, 1.04);
      k.tube(k.hi && q - p > 2.5 ? [at(p, y), at((p + q) / 2, y + 0.008), at(q, y)] : [at(p, y), at(q, y)], r, { seg: k.n(9, 6), cap: 'end' });
    }
  }
}
/** Framed window with cross bars, curtains and faded shutters, facing -Z, centred at (0, 0) in the current frame. */
function window_(k, w, h, { shutters, cloth = [0.45, 0.12, 0.07], e = 0.5 } = {}) {
  pane(k, [[w / 2, -h / 2, 0], [-w / 2, -h / 2, 0], [-w / 2, h / 2, 0], [w / 2, h / 2, 0]], { r: 0.01, seal: 0, bulge: 0.12, mat: { ...WINDOW, e } });
  if (k.hi && cloth) {
    k.use({ l: 'web', c: cloth, r: 0.95, in: 1, e: 0.035, s: 0.6 });
    for (const s of [-1, 1]) k.grid(8, 3, (u, v) => {
      const x = s * (w / 2 - u * w * (0.3 - 0.12 * Math.sin(v * 2.2))); return [x, -h / 2 + v * h, -0.012 - 0.008 * (Math.round(u * 8) % 2)];
    }, { flip: s < 0 });
  }
  k.use({ ...PINE, c: [0.55, 0.52, 0.45] }); const f = 0.07;
  for (const s of [-1, 1]) {
    k.box(s * (w / 2 + f / 2 - 0.005), 0, -0.02, f, h + f * 2, 0.07, { bevel: 0.006 }); k.box(0, s * (h / 2 + f / 2 - 0.005), -0.02, w, f, 0.07, { bevel: 0.006 });
  }
  k.box(0, 0, -0.03, 0.03, h, 0.025, {}); k.box(0, h * 0.08, -0.03, w, 0.03, 0.025, {}); k.box(0, -h / 2 - f, -0.06, w + 0.26, 0.035, 0.16, { bevel: 0.006 });
  if (shutters) for (const s of [-1, 1]) {
    k.use({ l: 'peel', c: shutters, r: 0.8, s: 1.2 }); k.box(s * (w / 2 + f + 0.2), 0, -0.02, 0.36, h + 0.1, 0.03, { bevel: 0.005 });
    if (k.hi) {
      k.use({ l: 'peel', c: shutters.map((v) => v * 0.8), r: 0.8 }); for (const y of [-0.3, 0.3]) k.box(s * (w / 2 + f + 0.2), y * h, -0.042, 0.34, 0.07, 0.016, {});
    }
  }
}

/** Gary's cabin. Front (porch) faces -Z. 7 m wide, stone chimney on the +X side. */
export function* cabin(k) {
  const W = 3.4, zf = -2.0, zb = 4.0, fl = 0.5, R = 0.135, n = 10, wh = fl + 0.05 + R * 2 + (n - 1) * R * 1.84, rw = wh + 0.26, ridge = rw + 2.35, eave = 0.75,
    pf = -4.55, sl = (ridge - rw) / W, r = k.r, from = k.nv;
  k.use({ l: 'stone', c: [0.42, 0.41, 0.39], r: 0.95 }); k.box(0, fl / 2 - 0.35, (zf + zb) / 2, W * 2 + 0.16, fl + 0.7, zb - zf + 0.16, { skip: '-y', grain: 'x' });
  for (const x of [-3.1, -1.05, 1.05, 3.1]) k.box(x, 0, pf + 0.2, 0.42, 0.62, 0.42, { bevel: 0.03 });
  logWall(k, [-W, zf], [W, zf], fl, n, R, [[0.62, 1.92, 1.35, 2.42], [2.84, 3.96, 0.4, 2.62], [4.88, 6.18, 1.35, 2.42]], 0.85);
  yield; logWall(k, [-W, zb], [W, zb], fl, n, R, [[2.7, 4.0, 1.35, 2.42]]);
  logWall(k, [-W, zf], [-W, zb], fl + R * 0.92, n, R, [[1.2, 2.5, 1.35, 2.42], [3.9, 5.0, 1.35, 2.42]]);
  yield; logWall(k, [W, zf], [W, zb], fl + R * 0.92, n, R, [[0.6, 1.7, 1.35, 2.42]]); yield;
  k.use({ ...DARK, in: 1 }); k.box(0, fl + 1.2, (zf + zb) / 2, W * 2 - 0.16, 2.4, zb - zf - 0.16, { skip: '-y' });          // no light leaks between logs
  k.at([-2.13, 1.88, zf - 0.1], 0, () => window_(k, 1.16, 0.95, { shutters: [0.10, 0.17, 0.12] }));
  k.at([2.13, 1.88, zf - 0.1], 0, () => window_(k, 1.16, 0.95, { shutters: [0.10, 0.17, 0.12] }));
  k.at([0, 1.88, zb + 0.1], [0, Math.PI, 0], () => window_(k, 1.16, 0.95));
  for (const z of [zf + 1.85, zf + 4.45])
    k.at([-W - 0.1, 1.88, z], [0, Math.PI / 2, 0], () => window_(k, z > 0.5 && z > 2 ? 0.98 : 1.16, 0.95, { shutters: [0.10, 0.17, 0.12] }));
  k.at([W + 0.1, 1.88, zf + 1.15], [0, -Math.PI / 2, 0], () => window_(k, 0.98, 0.95)); yield;
  // door
  k.use({ l: 'peel', c: [0.30, 0.055, 0.04], r: 0.75, s: 1.1 }); k.box(0, fl + 1.02, zf - 0.06, 0.92, 2.02, 0.06, { bevel: 0.006 });
  k.use({ ...PINE, c: [0.55, 0.52, 0.45] }); for (const s of [-1, 1]) k.box(s * 0.51, fl + 1.03, zf - 0.09, 0.1, 2.12, 0.14, { bevel: 0.008 });
  k.box(0, fl + 2.1, zf - 0.09, 1.12, 0.11, 0.14, { bevel: 0.008 });
  k.at([0, fl + 1.58, zf - 0.1], 0, () => pane(k, [[0.17, -0.2, 0], [-0.17, -0.2, 0], [-0.17, 0.2, 0], [0.17, 0.2, 0]],
    { r: 0.02, seal: 0.014, sealMat: { ...PINE, c: [0.5, 0.47, 0.4] }, mat: WINDOW }));
  k.use(IRON); for (const y of [0.35, 1.7]) k.box(-0.2, fl + y, zf - 0.1, 0.5, 0.05, 0.012, {}); k.ball(0.36, fl + 1.0, zf - 0.13, 0.034, { seg: 8, rings: 6 });
  rack(k, 0, fl + 2.42, zf - 0.17, 1.5);
  k.at([1.02, fl + 1.42, zf - 0.17], [0, Math.PI, 0.03], () => {
    k.use(paint([0.5, 0.5, 0.5], 0.85)); k.box(0, 0, -0.012, 0.5, 0.32, 0.02, {}); k.picture(SIGN.gary, 0.5, 0.31);
  });
  yield;
  // gables of upright boards, with a loft window
  for (const [z, s] of [[zf - 0.02, -1], [zb + 0.02, 1]]) {
    const m = k.n(30, 10);
    for (let i = 0; i < m; i++) {
      const x = lerp(-W, W, (i + 0.5) / m), top = ridge - Math.abs(x) * sl - 0.06; if (top - wh < 0.05) continue; k.use({ ...BOARD, j: 0.2 });
      k.box(x, (wh - 0.1 + top) / 2, z + s * r.range(0, 0.012), (2 * W) / m - 0.006, top - wh + 0.1, 0.03, { grain: 'y' });
    }
    k.use(DARK); k.at([0, 0, z - s * 0.05], 0, () => k.extrude([[-W + 0.3, wh - 0.05], [W - 0.3, wh - 0.05], [0, ridge - 0.3]], 0.02, {}));
    k.at([0, wh + 1.12, z + s * 0.05], s < 0 ? 0 : [0, Math.PI, 0], () => window_(k, 0.56, 0.56, { cloth: null, e: 0.3 }));
  }
  yield;
  // roof runs out over the porch
  const z0 = pf - 0.35, z1 = zb + 0.6, X = W + eave, top = (x, z) => ridge + 0.12 - x * sl - 0.05 * Math.sin(((z - z0) / (z1 - z0)) * Math.PI);
  k.mirror(() => {
    k.use(SHAKE);
    k.grid(k.n(14, 5), k.n(8, 3), (u, v) => {
      const z = lerp(z0, z1, u), x = lerp(X, 0, v); return [x, top(x, z) + 0.012 * noise2(z * 1.7, x * 2.1), z];
    }, { two: 0.09, flip: true, inner: { ...BOARD, c: [0.2, 0.15, 0.1], in: 1 } });
    k.use({ ...PINE, c: [0.3, 0.2, 0.12] }); for (const z of [z0, z1]) k.beam([X + 0.02, top(X, z) - 0.08, z], [0, top(0, z) - 0.08, z], 0.04, 0.2);
    for (let i = 0; i <= k.n(13, 4); i++) {
      const z = lerp(z0 + 0.3, z1 - 0.3, i / k.n(13, 4)); k.use({ ...PINE, c: [0.24, 0.165, 0.1], in: 1 });
      k.beam([X - 0.06, top(X, z) - 0.17, z], [z < zf ? 0.02 : W - 0.1, top(z < zf ? 0 : W - 0.1, z) - 0.17, z], 0.07, 0.12);
    }
  });
  k.use(SHAKE); for (const s of [-1, 1]) k.beam([s * 0.09, ridge + 0.1, z0 - 0.02], [s * 0.09, ridge + 0.1, z1 + 0.02], 0.22, 0.03, { roll: s * -0.6 });
  yield;
  // porch
  k.use({ ...GREY, c: [0.29, 0.25, 0.2] }); const pn = k.n(48, 12);
  for (let i = 0; i < pn; i++)
    k.box(lerp(-W - 0.05, W + 0.05, (i + 0.5) / pn), fl - 0.02, (pf + zf) / 2, (2 * W + 0.1) / pn - 0.008, 0.045, zf - pf - 0.05, { grain: 'z' });
  k.use({ ...LOG, c: [0.24, 0.16, 0.09] }); k.beam([-W, fl - 0.13, pf + 0.12], [W, fl - 0.13, pf + 0.12], 0.14, 0.18); const beamY = 2.92;
  for (const x of [-3.2, -1.05, 1.05, 3.2]) { k.use(LOG); k.cyl([x, fl, pf + 0.18], [x, x * x > 4 ? 2.94 : beamY, pf + 0.18], 0.1, 0.088, { seg: k.n(12, 7) }); }
  k.use(LOG); k.tube([[-W - 0.36, beamY + 0.02, pf + 0.18], [0, beamY, pf + 0.18], [W + 0.36, beamY + 0.02, pf + 0.18]], 0.115, { cap: 'end' });
  k.cyl([0, beamY + 0.08, pf + 0.18], [0, ridge - 0.12, pf + 0.18], 0.08, 0.075);
  k.mirror(() => k.cyl([0.05, beamY + 0.4, pf + 0.18], [1.3, beamY + 1.35, pf + 0.18], 0.055, 0.05));
  k.mirror(() => {
    k.use(LOG);
    for (const [a, b] of [[[1.05, pf + 0.18], [3.2, pf + 0.18]], [[3.2, pf + 0.18], [3.3, zf]]]) {
      for (const y of [0.92, 0.18]) k.cyl([a[0], fl + y, a[1]], [b[0], fl + y, b[1]], 0.045, 0.042, { seg: k.n(8, 5) }); const m = k.n(9, 0);
      for (let i = 1; i < m; i++) {
        const t = i / m; k.cyl([lerp(a[0], b[0], t), fl + 0.18, lerp(a[1], b[1], t)], [lerp(a[0], b[0], t), fl + 0.92, lerp(a[1], b[1], t)], 0.022, 0.02, { seg: 5 });
      }
    }
  });
  k.use({ ...GREY, c: [0.3, 0.26, 0.2] }); for (let i = 0; i < 3; i++) { k.box(0, 0.1 + i * 0.15, pf - 0.65 + i * 0.28, 1.7, 0.045, 0.32, { grain: 'x', bevel: 0.006 }); }
  for (const s of [-1, 1]) k.beam([s * 0.8, -0.02, pf - 0.82], [s * 0.8, 0.42, pf + 0.02], 0.05, 0.2);
  yield;
  // chimney
  k.use({ l: 'stone', c: [0.47, 0.45, 0.42], r: 0.95 }); const cz = 1.7; k.box(W + 0.52, 1.2, cz, 0.85, 3.4, 1.5, { skip: '-y' });
  k.poly([[W + 0.1, 2.9, cz - 0.75], [W + 0.945, 2.9, cz - 0.75], [W + 0.945, 2.9, cz + 0.75], [W + 0.1, 2.9, cz + 0.75], [W + 0.14, 3.5, cz - 0.42],
    [W + 0.88, 3.5, cz - 0.42], [W + 0.88, 3.5, cz + 0.42], [W + 0.14, 3.5, cz + 0.42]], [[0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]);
  k.box(W + 0.51, 4.7, cz, 0.74, 2.45, 0.84, {}); k.use(CONC); k.box(W + 0.51, 5.96, cz, 0.92, 0.1, 1.02, { bevel: 0.02 }); k.use({ l: 'rock', c: [0.05, 0.045, 0.04] });
  k.cyl([W + 0.51, 6, cz], [W + 0.51, 6.22, cz], 0.17, 0.15, { seg: k.n(12, 7) });
  // lived-in: bench, boots, snowshoes, lamp by the door, meter box
  k.use({ ...PINE, c: [0.36, 0.24, 0.13], in: 0.7 }); k.box(-2.15, fl + 0.44, zf - 0.42, 1.5, 0.05, 0.42, { grain: 'x', bevel: 0.01 });
  k.box(-2.15, fl + 0.8, zf - 0.2, 1.5, 0.16, 0.035, { grain: 'x', bevel: 0.008 }); for (const x of [-2.8, -1.5]) k.box(x, fl + 0.22, zf - 0.42, 0.05, 0.42, 0.38, {});
  if (k.hi) {
    k.use(paint([0.05, 0.065, 0.045], 0.5, { g: 0.6, in: 0.7 }));
    for (const x of [0.72, 0.9]) {
      k.tube([[x, fl + 0.05, zf - 0.32], [x, fl + 0.06, zf - 0.46]], 0.052, { seg: 8, cap: 'round' });
      k.tube([[x, fl + 0.04, zf - 0.3], [x, fl + 0.34, zf - 0.29]], 0.055, { seg: 8 });
    }
  }
  k.use(DARK); k.box(0.72, fl + 1.98, zf - 0.18, 0.12, 0.03, 0.12, { bevel: 0.01 }); k.use({ l: 'paint', c: [1, 0.62, 0.26], r: 0.2, e: 1, j: 0 });
  k.lathe([[0, 0], [0.045, 0.01], [0.055, 0.1], [0.04, 0.14]], { at: [0.72, fl + 1.83, zf - 0.18], seg: k.n(10, 6) });
  yield; k.paint(from, (x, y, z, nx, ny, nz, c) => { c.g = Math.max(c.g, 0.45 * smooth(0.7, 0, y)); });
  return { chimney: [W + 0.51, 6.25, cz], lamp: [0.72, fl + 1.9, zf - 0.3], wreath: [0, fl + 1.2, zf - 0.12], deck: [-W - 0.05, pf, W + 0.05, zf, fl], H: ridge };
}
/** A cedar strip of icicles along an eave of length 2L, for winter. */
export function icicles(k, o = {}) {
  const L = o.L ?? 4, r = k.r; k.use(paint([0.62, 0.72, 0.8], 0.06, { tr: 0.9, in: 1 }));
  for (let x = -L; x < L; x += r.range(0.06, 0.3)) {
    const l = r.range(0.06, 0.5) * (0.4 + 0.6 * Math.abs(Math.sin(x * 1.7))), w = 0.008 + l * 0.035;
    k.tube([[x, 0, 0], [x + r.range(-0.01, 0.01), -l * 0.5, 0], [x + r.range(-0.015, 0.015), -l, 0]], (t) => w * (1 - t * 0.92), { seg: k.n(6, 4), cap: '' });
  }
}

/** What is left when the outhouse is gone: a hole nobody wants to have looked into. */
export function pit(k) {
  const from = k.nv; k.use({ l: 'ground', c: [0.062, 0.052, 0.043], r: 1, j: 0 });
  k.grid(k.n(22, 10), k.n(8, 5), (u, v) => {
    const a = u * TAU, rr = 0.92 * (1 - v) * (1 + 0.1 * noise2(Math.cos(a) * 1.6, Math.sin(a) * 1.6 + 4));
    return [Math.cos(a) * rr, 0.085 * Math.sin(Math.min(1, v / 0.7) * Math.PI) - 0.02 + 0.035 * smooth(0.7, 0.8, v), Math.sin(a) * rr];
  }, { wrap: true, flip: true });
  k.paint(from, (x, y, z, nx, ny, nz, c) => { const d = smooth(0.2, 0.42, Math.hypot(x, z)); c.c = c.c.map((v) => v * d); }); return {};
}
export function outhouse(k) {
  const from = k.nv, W = 0.65;
  for (let i = 0; i < 7; i++) {
    const x = lerp(-W, W, (i + 0.5) / 7); for (const s of [-1, 1]) { k.use(BOARD, { j: 0.22 }); k.box(s * W, 1.05, x, 0.03, 2.1 - 0.0 * i, 0.176, { grain: 'y' }); }
    k.use(BOARD, { j: 0.22 }); k.box(x, 1.1, W, 0.176, 2.2, 0.03, { grain: 'y' }); k.box(x, 1.02, -W - 0.02, 0.18, 1.9, 0.03, { grain: 'y' });
  }
  k.use(DARK, { in: 1 }); k.box(0, 1.1, 0, 1.2, 1.9, 1.2, {}); k.use(GREY, { c: [0.21, 0.175, 0.135], j: 0.2, g: 0.4 });
  for (let i = 0; i < 6; i++) k.box(lerp(-0.6, 0.6, (i + 0.5) / 6), 0.12, 0, 0.192, 0.03, 1.24, { grain: 'z' });
  for (const x of [-0.46, 0.46]) k.box(x, 0.052, 0, 0.1, 0.105, 1.3, { grain: 'z' });
  k.at([0, 0.104, 0.2], [Math.PI / 2, 0, 0], () => {
    k.use(paint([0.004, 0.004, 0.004], 1, { in: 1 }));
    k.extrude([...Array(16)].map((_, i) => [Math.cos((i / 16) * TAU) * 0.17, Math.sin((i / 16) * TAU) * 0.2]), 0.004, {});
  });
  k.at([0.06, 1.62, -W - 0.037], [0, Math.PI, 0], () => {
    k.use(paint([0.006, 0.006, 0.006], 1, { in: 1 }));
    const a = [...Array(9)].map((_, i) => { const t = -1.3 + (i / 8) * 2.6; return [Math.cos(t) * 0.1, Math.sin(t) * 0.1]; }), b = [...Array(7)].map((_, i) => {
      const t = 1.05 - (i / 6) * 2.1; return [Math.cos(t) * 0.09 - 0.045, Math.sin(t) * 0.098];
    });
    k.extrude([...a, ...b], 0.004, {});
  });
  k.use({ ...PINE, c: [0.3, 0.22, 0.14] }); for (const y of [0.45, 1.75]) k.box(0, y, -W - 0.045, 1.1, 0.08, 0.02, {}); k.use(SHAKE);
  k.at([0, 2.22, 0], [0.16, 0, 0], () => k.box(0, 0, 0, 1.6, 0.06, 1.75, {})); k.warp(from, (p) => { p[0] += p[1] * 0.045; });
  return { box: [0.68, 1.1, 0.7], mass: 140 };
}

/** Lakeside jetty: from the shore at the origin out along -Z, with a T at the end. deckY above water, foot = depth of the posts. */
export function dock(k) {
  const L = 14, w = 0.95, y = 0.62, r = k.r, m = k.n(92, 26);
  const plank = (x, z, len, wd) => {
    k.use(GREY, { j: 0.25 });
    k.box(x + r.range(-0.03, 0.03), y + r.range(-0.006, 0.006), z, len, 0.04, wd, { grain: 'x', rot: [0, r.range(-0.012, 0.012), r.range(-0.01, 0.01)] });
  };
  for (let i = 0; i < m; i++) { if (k.hi && (i === 23 || i === 61)) continue; const z = 0.6 - ((L - 1.6) * (i + 0.5)) / m; plank(0, z, w * 2, (L - 1.6) / m - 0.012); }
  for (let i = 0; i < k.n(16, 5); i++) plank(0, -L + 1.0 - (2.4 * (i + 0.5)) / k.n(16, 5), 4.6, 2.4 / k.n(16, 5) - 0.012);
  k.use(GREY, { c: [0.22, 0.19, 0.15] }); for (const x of [-0.78, 0.78]) k.box(x, y - 0.12, -L / 2 + 0.6, 0.09, 0.18, L - 1.2, {});
  for (const z of [-L - 1.2, -L + 0.8]) k.box(0, y - 0.12, z, 4.5, 0.18, 0.09, {});
  const post = (x, z, up, lean = 0) => {
    k.use({ l: 'log', c: [0.25, 0.2, 0.15] }); const from = k.nv; k.tube([[x + lean, -2.1, z], [x, up, z + lean]], 0.095, { seg: k.n(10, 6), cap: 'end' });
    k.paint(from, (px, py, pz, nx, ny, nz, c) => {
      const wet = smooth(0.35, 0.05, py); for (let j = 0; j < 3; j++) c.c[j] *= 1 - 0.6 * wet; if (py < 0.12) c.c[1] += 0.02;
    });
  };
  for (const z of [-1.5, -4.6, -7.7, -10.8]) for (const s of [-1, 1]) post(s * 1.04, z, 0.95 + (z === -7.7 && s > 0 ? 0.35 : 0), s * 0.04);
  for (const x of [-2.25, 0, 2.25]) for (const z of [-L - 1.4, -L + 0.95]) post(x, z, x ? 1.15 : 0.55, 0.03);
  k.use(ALU, { r: 0.55, m: 0.6 });
  k.at([1.4, 0, -L - 1.52], 0, () => {
    for (const s of [-1, 1]) k.tube([[s * 0.2, -0.9, 0], [s * 0.2, 1.25, 0], [s * 0.2, 1.35, 0.25], [s * 0.2, 0.7, 0.4]], 0.02, { seg: k.n(7, 4) });
    for (let i = 0; i < 5; i++) k.tube([[-0.2, -0.6 + i * 0.27, 0], [0.2, -0.6 + i * 0.27, 0]], 0.015, { seg: 5 });
  });
  k.use(ROPE);
  for (const [x, z] of [[-1.04, -7.7], [1.04, -4.6], [2.25, -L + 0.95]]) k.tube([...Array(22)].map((_, i) => {
    const a = (i / 7) * TAU; return [x + Math.cos(a) * 0.112, 0.72 + i * 0.0075, z + Math.sin(a) * 0.112];
  }), 0.012, { seg: 5 });
  for (const [x, z, s] of [[-1.0, -6.2, -1], [1.0, -9.2, 1]]) k.at([x + s * 0.13, 0.35, z], [0, Math.PI / 2, 0], () => {
    k.use(paint([0.024, 0.024, 0.024], 0.85, { g: 0.25 }));
    k.tube([...Array(k.n(18, 9))].map((_, i, q) => {
      const a = (i / q.length) * TAU; return [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0];
    }), 0.09, { closed: true, seg: k.n(8, 5), up: [0, 0, 1] });
  });
  return { deck: [[-w, -L + 0.95, w, 0.75], [-2.3, -L - 1.42, 2.3, -L + 1.02]], y: y + 0.02 };
}
/** Two-Plank Bridge: runs along Z, 2L long, deck top at 0, trestle legs reach down `drop`. */
export function bridge(k, o = {}) {
  const L = o.L ?? 14.5, W = 1.75, r = k.r, sag = (z) => -0.16 * Math.cos((z / L) * Math.PI * 0.5) ** 2; k.use(LOG, { c: [0.24, 0.18, 0.12] });
  for (const x of [-1.15, 0, 1.15]) k.tube([-L, -L * 0.5, 0, L * 0.5, L].map((z) => [x, sag(z) - 0.42, z]), 0.2, { seg: k.n(10, 6), cap: 'end' }); const m = k.n(84, 24);
  for (let i = 0; i < m; i++) {
    if (k.hi && [17, 40, 41, 66].includes(i)) continue; const z = lerp(-L, L, (i + 0.5) / m); k.use(GREY, { c: [0.25, 0.21, 0.165], j: 0.25 });
    k.box(r.range(-0.08, 0.08), sag(z) - 0.17, z, W * 2 + r.range(-0.12, 0.12), 0.1, (2 * L) / m - 0.02, { grain: 'x', rot: [0, r.range(-0.015, 0.015), 0] });
  }
  for (const x of [-0.72, 0.72]) for (const dx of [-0.17, 0.17]) for (let i = 0; i < 6; i++) {
    const a = lerp(-L, L, i / 6) + 0.02, b = lerp(-L, L, (i + 1) / 6) - 0.02; k.use(GREY, { c: [0.33, 0.29, 0.23], j: 0.2 });
    k.beam([x + dx + r.range(-0.015, 0.015), sag(a) - 0.088, a], [x + dx + r.range(-0.015, 0.015), sag(b) - 0.088, b], 0.32, 0.055);
  } // the two running planks
  k.mirror(() => { k.use(LOG, { c: [0.26, 0.2, 0.135] }); k.tube([-L, 0, L].map((z) => [W - 0.12, sag(z) + 0.02, z]), 0.11, { seg: k.n(8, 5), cap: 'end' }); });
  for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) {
    const z = lerp(-L + 0.4, L - 0.4, i / 8); if (s > 0 && (i === 3 || i === 4)) continue; k.use(LOG, { c: [0.27, 0.21, 0.145] });
    k.cyl([s * (W + 0.02), sag(z) - 0.5, z], [s * (W + 0.06), sag(z) + 0.98, z + r.range(-0.05, 0.05)], 0.062, 0.055, { seg: k.n(8, 5), cap: 'end' });
  }
  k.use(LOG, { c: [0.3, 0.235, 0.16] }); k.tube([-L + 0.2, -L / 2, 0, L / 2, L - 0.2].map((z) => [-W - 0.05, sag(z) + 0.95, z]), 0.05, { cap: 'end', seg: k.n(8, 5) });
  k.tube([[W + 0.05, sag(-L) + 0.95, -L + 0.2], [W + 0.05, 0.86, -L * 0.42]], 0.05, { cap: 'end', seg: k.n(8, 5) });
  k.tube([[W + 0.05, 0.88, L * 0.14], [W + 0.05, sag(L) + 0.95, L - 0.2]], 0.05, { cap: 'end', seg: k.n(8, 5) });
  k.tube([[W + 0.1, 0.84, -L * 0.42], [W + 0.4, -0.5, -L * 0.12]], 0.05, { cap: 'end', seg: k.n(8, 5) });
  for (const z of [-4.6, 4.6]) {
    k.use(LOG, { c: [0.2, 0.155, 0.11] }); const from = k.nv; k.tube([[-1.9, sag(z) - 0.75, z], [1.9, sag(z) - 0.75, z]], 0.17, { cap: 'end', seg: k.n(10, 6) });
    for (const [x, q] of [[-1.35, -1.8], [0, 0], [1.35, 1.8]]) for (const e of [-0.18, 0.18])
      k.cyl([x, sag(z) - 0.8, z + e], [q, -3.6, z + e * 3], 0.13, 0.14, { seg: k.n(9, 5) });
    k.beam([-1.5, sag(z) - 1.0, z + 0.36], [1.6, -2.4, z + 0.5], 0.06, 0.2);
    k.paint(from, (x, y, zz, nx, ny, nz, c) => { if (y < -1.35) for (let j = 0; j < 3; j++) c.c[j] *= 0.45; });
  }
  return { deck: [-W, -L, W, L] };
}

/** Fire lookout: 17 m of angle iron, a zigzag stair and a glass cabin with a stove. */
export function tower(k) {
  const H = 17.2, B = 2.7, T = 1.5, N = 5, at = (sx, sz, y) => {
    const w = lerp(B, T, y / H); return [sx * w, y, sz * w];
  }, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], ang = (a, b, s) => { k.use(STEEL); k.beam(a, b, s, s); };
  for (const [x, z] of C) { k.use(CONC); k.box(x * B, -0.1, z * B, 0.75, 0.7, 0.75, { bevel: 0.05 }); ang(at(x, z, 0.2), at(x, z, H), 0.15); }
  for (let i = 0; i < N; i++) {
    const a = 0.3 + (i * (H - 0.3)) / N, b = 0.3 + ((i + 1) * (H - 0.3)) / N;
    for (let q = 0; q < 4; q++) {
      const p = C[q], n = C[(q + 1) % 4]; ang(at(...p, b), at(...n, b), 0.08); ang(at(...p, a), at(...n, b), 0.05); ang(at(...n, a), at(...p, b), 0.05);
    } // stair flight with landing
    const w = lerp(B, T, b / H) * 0.72, s = i % 2 ? 1 : -1, f = [s * w * 0.55, a, -s * w], g = [s * w * 0.55, b, s * w], st = k.n(15, 5); k.use(STEEL);
    for (const e of [-0.36, 0.36]) {
      k.beam([f[0] + e, f[1], f[2]], [g[0] + e, g[1], g[2]], 0.035, 0.16);
      if (k.hi) k.tube([[f[0] + e, f[1] + 0.95, f[2]], [g[0] + e, g[1] + 0.95, g[2]]], 0.018, { seg: 5 });
    }
    for (let j = 1; j <= st; j++) { const t = j / st; k.use(GREY); k.box(f[0], lerp(f[1], g[1], t) - 0.02, lerp(f[2], g[2], t), 0.7, 0.035, 0.24, { grain: 'x' }); }
    k.use(GREY); k.box(0, b, s * (w + 0.35), w * 2.2, 0.05, 0.8, { grain: 'x' });
  }
  const y = H + 0.1, c = 1.62, D = 2.5; k.use(GREY, { j: 0.2 });
  for (let i = 0; i < k.n(24, 8); i++) k.box(lerp(-D, D, (i + 0.5) / k.n(24, 8)), y, 0, (2 * D) / k.n(24, 8) - 0.015, 0.05, D * 2, { grain: 'z' }); k.use(STEEL);
  for (const s of [-1, 1]) {
    k.beam([-D, y - 0.12, s * D * 0.96], [D, y - 0.12, s * D * 0.96], 0.08, 0.16); k.beam([s * D * 0.96, y - 0.12, -D], [s * D * 0.96, y - 0.12, D], 0.08, 0.16);
  }
  for (let q = 0; q < 4; q++) {
    const p = C[q], n = C[(q + 1) % 4]; for (const h of [0.55, 1.05]) k.tube([[p[0] * D, y + h, p[1] * D], [n[0] * D, y + h, n[1] * D]], 0.02, { seg: k.n(6, 4) });
    for (let i = 0; i < 4; i++) { const m = mix([p[0] * D, y, p[1] * D], [n[0] * D, y, n[1] * D], i / 4); k.tube([m, [m[0], y + 1.05, m[2]]], 0.02, { seg: k.n(6, 4) }); }
  }
  for (let q = 0; q < 4; q++) k.at([0, y, 0], (q * Math.PI) / 2, () => {
    k.use({ l: 'peel', c: [0.45, 0.44, 0.38], r: 0.75 }); k.box(0, 0.5, -c, c * 2, 1.0, 0.06, { grain: 'x' }); k.box(0, 2.42, -c, c * 2, 0.24, 0.06, { grain: 'x' });
    for (const x of [-1.58, -0.8, 0, 0.8, 1.58]) k.box(x, 1.65, -c, 0.08, 1.4, 0.08, {});
    for (let i = 0; i < 4; i++) {
      const x = -1.19 + i * 0.793;
      if (q === 1 && i === 2) {
        k.use(paint([0.008, 0.008, 0.009], 0.9, { in: 1 })); k.box(x, 1.65, -c + 0.05, 0.7, 1.3, 0.02, {});
      } else pane(k, [[x + 0.355, 1.0, -c], [x - 0.355, 1.0, -c], [x - 0.355, 2.3, -c], [x + 0.355, 2.3, -c]],
        { r: 0.01, seal: 0, mat: { ...WINDOW, e: 0.28 }, bulge: 0.08 });
    }
  });
  k.use(TIN, { c: [0.42, 0.46, 0.44] }); const e = c + 0.55, ap = y + 3.75;
  k.poly([[-e, y + 2.5, -e], [e, y + 2.5, -e], [e, y + 2.5, e], [-e, y + 2.5, e], [0, ap, 0]], [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [0, 1, 2, 3]],
    { uv: (p, n) => (Math.abs(n[0]) > Math.abs(n[2]) ? [p[2], Math.abs(p[0])] : [p[0], Math.abs(p[2])]) });
  k.use(IRON); k.cyl([0, ap - 0.1, 0], [0, ap + 1.7, 0], 0.025, 0.012, { seg: 6 }); k.cyl([0.95, y + 2.6, 0.6], [0.95, y + 3.7, 0.6], 0.07, 0.07, { seg: k.n(9, 5) });
  k.use(STEEL); k.tube([[-1.4, y + 2.6, 1.2], [-1.4, y + 4.9, 1.2]], 0.018, { seg: 5 });
  for (const h of [4.2, 4.5, 4.8]) k.tube([[-1.75, y + h, 1.2], [-1.05, y + h, 1.2]], 0.01, { seg: 4 });
  k.use({ l: 'canvas', c: [0.62, 0.16, 0.04], tr: 0.6, flex: 0.6 });
  k.grid(6, 2, (u, v) => [u * 0.9, ap + 1.62 - v * 0.42 - u * 0.1 * (0.5 - v), 0.02 * Math.sin(u * 8)], { two: 0.004 });
  return { H: ap, box: [B, H / 2, B] };
}

/** Rusted beehive burner, the cathedral of a dead sawmill. */
export function burner(k) {
  const from = k.nv; k.use({ l: 'rust', c: [0.55, 0.52, 0.5], r: 0.92, m: 0.12 });
  const n = k.n(32, 14), P = [[3.9, 0], [3.55, 1.6], [3.1, 3.4], [2.6, 5.2], [2.15, 6.9]];
  k.grid(n, 4, (u, v) => {
    const j = Math.round(v * 4), a = u * TAU, open = Math.abs(((a + Math.PI) % TAU) - Math.PI) < 0.36 && j < 2, q = P[j];
    return [Math.sin(a) * q[0], open ? (j ? 2.0 : 1.98) : q[1], -Math.cos(a) * (open ? lerp(P[1][0], P[0][0], 0.1) : q[0])];
  }, { two: 0.03, wrap: true, flip: true, inner: { l: 'rust', c: [0.1, 0.09, 0.09], in: 1 } });
  k.use({ l: 'rust', c: [0.4, 0.38, 0.36], r: 0.95, m: 0.1 });
  for (let i = 0; i < k.n(16, 8); i++) {
    const a = ((i + 0.5) / k.n(16, 8)) * TAU; k.tube(P.map(([r, y]) => [Math.sin(a) * (r + 0.05), y, -Math.cos(a) * (r + 0.05)]), 0.055, { seg: 4 });
  }
  for (const j of [1, 2, 3, 4]) k.tube([...Array(n)].map((_, i) => {
    const a = (i / n) * TAU; return [Math.sin(a) * (P[j][0] + 0.04), P[j][1], -Math.cos(a) * (P[j][0] + 0.04)];
  }), 0.05, { closed: true, seg: 4 });
  const rib = k.n(12, 7);
  for (let i = 0; i < rib; i++) {
    const a = (i / rib) * TAU;
    k.tube([...Array(k.n(6, 4))].map((_, j, q) => {
      const t = (j / (q.length - 1)) * Math.PI / 2; return [Math.sin(a) * 2.15 * Math.cos(t), 6.9 + 1.7 * Math.sin(t), -Math.cos(a) * 2.15 * Math.cos(t)];
    }), 0.035, { seg: 4 });
  }
  for (const t of [0.45, 0.95]) k.tube([...Array(n)].map((_, i) => {
    const a = (i / n) * TAU; return [Math.sin(a) * 2.15 * Math.cos(t), 6.9 + 1.7 * Math.sin(t), -Math.cos(a) * 2.15 * Math.cos(t)];
  }), 0.03, { closed: true, seg: 4 });
  k.warp(from, (p) => { p[0] += p[1] * p[1] * 0.004; }); return { H: 8.6 };
}
/** Open mill shed with a saggy tin roof; the saw is still set up. Runs along X. */
export function millShed(k) {
  const L = 8.5, D = 4.4, r = k.r;
  for (const z of [-D, D]) for (let i = 0; i <= 5; i++) {
    const x = lerp(-L, L, i / 5), h = z < 0 ? 4.1 : 3.3; k.use({ l: 'log', c: [0.25, 0.2, 0.15] });
    k.cyl([x, -0.3, z], [x + (i === 5 && z < 0 ? 0.9 : 0), h - (i === 5 && z < 0 ? 1.2 : 0), z], 0.15, 0.13, { seg: k.n(10, 6) });
    if (k.hi && i < 5) { k.use(GREY); k.beam([x, h - 1.0, z], [x + 0.9, h - 0.05, z], 0.08, 0.1); }
  }
  k.use(GREY, { c: [0.24, 0.2, 0.16] }); k.beam([-L - 0.4, 4.15, -D], [L * 0.62, 4.1, -D], 0.18, 0.26);
  k.beam([L * 0.62, 4.08, -D], [L + 0.9, 2.95, -D - 0.1], 0.18, 0.26); k.beam([-L - 0.4, 3.35, D], [L + 0.4, 3.32, D], 0.18, 0.26);
  const roofY = (x, z) => lerp(4.4, 3.52, (z + D) / (2 * D)) - 1.35 * smooth(L * 0.5, L * 1.05, x) * smooth(D * 0.8, -D,
    z) - 0.12 * Math.sin(((x + L) / (2 * L)) * Math.PI * 2) ** 2;
  for (let i = 0; i <= k.n(11, 4); i++) {
    const x = lerp(-L, L, i / k.n(11, 4)); k.use(GREY, { in: 1 }); k.beam([x, roofY(x, -D - 0.6) - 0.12, -D - 0.6], [x, roofY(x, D + 0.6) - 0.12, D + 0.6], 0.07, 0.16);
  }
  for (let i = 0; i < 21; i++) for (const row of [0, 1]) {
    if ((i === 7 && row) || (i === 14 && !row) || (i === 15 && !row)) continue;
    const x = lerp(-L - 0.3, L + 0.3, i / 21), w = (2 * L + 0.6) / 21, z0 = row ? -0.3 : -D - 0.9, z1 = row ? D + 0.9 : 0.05, curl = r.chance(0.15) ? 0.16 : 0;
    k.use(TIN, { c: r.pick([[0.42, 0.4, 0.38], [0.5, 0.47, 0.45], [0.36, 0.33, 0.31]]) });
    k.grid(1, k.n(4, 2), (u, v) => {
      const X = x + u * (w + 0.05), z = lerp(z1, z0, v); return [X, roofY(X, z) + (row ? 0.01 : 0.03) + curl * v * v * (row ? 0 : 1) + 0.004 * (i % 2), z];
    }, { two: 0.012, flip: false });
  }
  // saw bench, blade, track
  k.use({ l: 'rust', c: [0.5, 0.5, 0.5], r: 0.9, m: 0.1 }); for (const z of [-0.75, 0.15]) k.box(-0.5, 0.52, z, 12, 0.09, 0.07, {});
  for (let i = 0; i < 9; i++) { k.use(GREY); k.box(-6 + i * 1.4, 0.24, -0.3, 0.16, 0.5, 1.5, {}); } k.use(GREY, { c: [0.26, 0.2, 0.15] });
  k.box(1.2, 0.72, 1.0, 2.6, 0.12, 1.1, { grain: 'x' }); for (const x of [0.1, 2.3]) k.box(x, 0.33, 1.0, 0.16, 0.68, 0.9, {});
  k.use({ l: 'rust', c: [0.55, 0.55, 0.55], r: 0.6, m: 0.5 }); const teeth = k.n(48, 16);
  k.at([1.2, 0.82, 0.42], 0, () => {
    k.extrude([...Array(teeth)].map((_, i) => { const a = (i / teeth) * TAU, R = i % 2 ? 0.66 : 0.72; return [Math.cos(a) * R, Math.sin(a) * R]; }), 0.012, {});
    k.cyl([0, 0, -0.06], [0, 0, 0.5], 0.05, 0.05, { seg: 10 });
  });
  k.use({ l: 'bark', c: [0.2, 0.15, 0.1] }); k.cyl([-3.8, 0.88, -0.3], [-0.6, 0.86, -0.28], 0.31, 0.27, { seg: k.n(16, 8), cap: 'end' });
  k.use({ l: 'rust', c: [0.6, 0.6, 0.6], r: 0.85 });
  for (const [x, R] of [[3.4, 0.5], [4.6, 0.3]]) k.at([x, 0.95, 1.6], [Math.PI / 2, 0, 0], () => {
    k.lathe([[R * 0.9, -0.09], [R, -0.09], [R, 0.09], [R * 0.9, 0.09], [R * 0.9, -0.09]], { seg: k.n(24, 10) });
    for (let i = 0; i < 5; i++) k.at([0, 0, 0], (i / 5) * TAU, () => k.box(R * 0.45, 0, 0, R * 0.9, 0.05, 0.05, {}));
  });
  k.rbox(4.2, 0.55, 2.6, 1.7, 1.05, 0.9, 0.08, { seg: k.n(2, 1) });
  return { posts: [-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => [lerp(-L, L, i / 5), s * D])), L, D };
}
/** Conveyor climbing along -Z from (0,1) to (0,h) at -Lz. */
export function conveyor(k) {
  const L = 11, h = 5.2, y = (t) => lerp(0.9, h, t), z = (t) => lerp(0, -L, t); k.use({ l: 'rust', c: [0.5, 0.48, 0.46], r: 0.9, m: 0.1 });
  for (const s of [-0.38, 0.38]) {
    k.beam([s, y(0), z(0)], [s, y(1), z(1)], 0.07, 0.2); k.beam([s, y(0) - 0.55, z(0.03)], [s, y(1) - 0.45, z(1)], 0.05, 0.06);
    for (let i = 0; i < k.n(12, 5); i++) {
      const a = i / k.n(12, 5), b = (i + 1) / k.n(12, 5); k.beam([s, y(a) - (i % 2 ? 0.52 : 0.06), z(a)], [s, y(b) - (i % 2 ? 0.06 : 0.52), z(b)], 0.035, 0.035);
    }
  }
  for (let i = 0; i <= k.n(16, 4); i++) { const t = i / k.n(16, 4); k.cyl([-0.4, y(t) + 0.02, z(t)], [0.4, y(t) + 0.02, z(t)], 0.05, 0.05, { seg: k.n(8, 5) }); }
  k.use(paint([0.035, 0.032, 0.03], 0.95, { g: 0.5 }));
  k.grid(1, k.n(24, 6), (u, v) => [(u - 0.5) * 0.66 + (v > 0.72 ? (v - 0.72) * 1.4 * u : 0),
    y(v) + 0.075 - 0.02 * Math.sin(v * 50) - (v > 0.72 ? (v - 0.72) * 2.2 * u * u : 0), z(v)], { two: 0.014, flip: true });
  k.use(GREY, { c: [0.24, 0.2, 0.16] });
  for (const t of [0.35, 0.72, 0.98]) for (const s of [-1, 1]) k.beam([s * (0.55 + t * 0.7), 0, z(t) + 0.2], [s * 0.36, y(t) - 0.1, z(t)], 0.13, 0.13);
  return { top: [0, h, -L] };
}
/** Weathered heap (sawdust, sand). */
export function heap(k, o = {}) {
  const R = o.R ?? 3.4, H = o.H ?? 2.3; k.use({ l: 'ground', c: o.c || [0.42, 0.29, 0.16], r: 1, s: 0.7, j: 0 });
  k.grid(k.n(26, 12), k.n(9, 5), (u, v) => {
    const a = u * TAU, q = 1 - v, rr = R * q * (1 + 0.12 * noise2(Math.cos(a) * 1.3 + 3, Math.sin(a) * 1.3)),
      y = H * (1.045 - Math.sqrt(q * q + 0.045) ** 1.2) * (1 + 0.1 * noise2(Math.cos(a) * 2 * q, Math.sin(a) * 2 * q + 5)) - 0.12;
    return [Math.cos(a) * rr, y, Math.sin(a) * rr];
  }, { wrap: true, flip: true });
  return { box: [R * 0.6, H / 2, R * 0.6] };
}
/** Decked logs waiting since the mill closed. Along Z. */
export function logDeck(k, o = {}) {
  const r = k.r, n = o.n ?? 7, rows = o.rows ?? 3, L = o.L ?? 5; k.use(LOG, { c: [0.25, 0.2, 0.15] });
  for (const z of [-L * 0.3, L * 0.3]) k.cyl([-n * 0.27 - 0.3, 0.1, z], [n * 0.27 + 0.3, 0.1, z], 0.12, 0.12, { cap: 'end', seg: k.n(8, 5) });
  for (let j = 0; j < rows; j++) for (let i = 0; i < n - j; i++) {
    const R = r.range(0.21, 0.28), x = (i - (n - 1 - j) / 2) * 0.54, y = 0.46 + j * 0.45; k.use({ l: r.chance(0.35) ? 'log' : 'bark', c: [0.24, 0.19, 0.14], r: 0.95 });
    const e = r.range(-0.35, 0.35);
    k.tube([[x, y, -L / 2 + e], [x + r.range(-0.03, 0.03), y, 0], [x, y, L / 2 + e * 0.6]], (t) => R * (1 - 0.12 * t), { seg: k.n(11, 6), cap: 'end' });
  }
  return { box: [n * 0.27, rows * 0.24 + 0.1, L / 2] };
}

/** Orchard barn, red once. It leans; a pole holds it up, or the other way round. Doors toward -Z. */
export function barn(k) {
  const W = 3.4, D = 4.2, h = 3.0, rd = 5.4, from = k.nv, r = k.r, P = { l: 'peel', c: [0.30, 0.055, 0.035], r: 0.9, j: 0.22 },
    top = (x) => rd - (Math.abs(x) * (rd - h)) / W;
  const board = (x, y0, y1, z, side, w) => {
    k.use(P); const g = r.range(-0.03, 0.09);
    if (side) k.box(side * W, (y0 + g + y1) / 2, z, 0.028, y1 - y0 - g, w, { grain: 'y' }); else k.box(x, (y0 + g + y1) / 2, z, w, y1 - y0 - g, 0.028, { grain: 'y' });
  };
  const nx = k.n(34, 12), nz = k.n(40, 14), bw = (2 * W) / nx, bz = (2 * D) / nz;
  for (let i = 0; i < nx; i++) {
    const x = lerp(-W, W, (i + 0.5) / nx);
    if (Math.abs(x) > 1.35 || !k.hi) board(x, Math.abs(x) > 1.35 ? 0 : 2.75, top(x), -D, 0, bw - 0.012); else {
      board(x, 2.75, Math.min(top(x), 3.55), -D, 0, bw - 0.012);
      if (Math.abs(x) > 0.55) board(x, 3.5, top(x), -D, 0, bw - 0.012); else board(x, 4.65, top(x), -D, 0, bw - 0.012);
    }
    if (!(k.hi && [5, 6, 21, 27].includes(i))) board(x, 0, top(x), D, 0, bw - 0.012);
  }
  for (const s of [-1, 1]) for (let i = 0; i < nz; i++) if (!(k.hi && ((s > 0 && [8, 9, 24].includes(i)) || (s < 0 && [13, 30, 31, 32].includes(i)))))
    board(0, 0, h, lerp(-D, D, (i + 0.5) / nz), s, bz - 0.012);
  k.use(GREY, { c: [0.24, 0.2, 0.15], in: 1 });
  for (const z of [-D + 0.1, -D / 3, D / 3, D - 0.1]) {
    k.mirror(() => { k.box(W - 0.14, h / 2, z, 0.18, h, 0.18, {}); k.beam([W - 0.1, h, z], [0, rd - 0.15, z], 0.12, 0.16); });
    k.box(0, h, z, 2 * W - 0.2, 0.18, 0.16, {});
  }
  for (const s of [-1, 1]) for (const y of [1.0, 2.0]) k.box(s * (W - 0.06), y, 0, 0.08, 0.12, 2 * D, {}); k.use({ l: 'ground', c: [0.2, 0.15, 0.085], in: 1 });
  k.box(0, 0.01, 0, 2 * W, 0.02, 2 * D, { skip: '-y' }); k.use({ l: 'straw', c: [0.42, 0.38, 0.32], in: 1 });
  k.grid(12, 5, (u, v) => {
    const a = u * TAU; return [1.7 + Math.cos(a) * 1.5 * (1 - v), 1.6 * v ** 0.7, 2.3 + Math.sin(a) * 1.6 * (1 - v)];
  }, { wrap: true, flip: true });
  for (let i = 0; i < 5; i++) {
    k.use({ l: 'straw', c: [0.46, 0.42, 0.36], in: 1 });
    k.rbox(-2.5 + (i % 2) * 0.12, 0.23 + Math.floor(i / 2) * 0.45, 2.9 - (i % 2) * 1.06, 0.55, 0.44, 1.0, 0.04, { seg: 1 });
  }
  k.mirror((s) => {
    for (let i = 0; i < 9; i++) {
      if (k.hi && s > 0 && (i === 3)) continue; const z = lerp(-D - 0.45, D + 0.45, i / 9), w = (2 * D + 0.9) / 9;
      k.use(TIN, { c: r.pick([[0.40, 0.33, 0.29], [0.46, 0.41, 0.38], [0.34, 0.27, 0.24]]) }); const lift = r.chance(0.2) ? 0.14 : 0;
      k.grid(1, k.n(4, 2), (u, v) => {
        const x = lerp(W + 0.5, 0, v);
        return [x, rd - (x * (rd - h)) / W + 0.09 + lift * (1 - v) ** 3 + 0.004 * (i % 2) - 0.09 * Math.sin(((z + D) / (2 * D)) * Math.PI) * v, z + u * (w + 0.04)];
      }, { two: 0.012, flip: true });
    }
  });
  k.use(TIN, { c: [0.35, 0.28, 0.25] });
  for (const s of [-1, 1]) k.beam([s * 0.1, rd + 0.09, -D - 0.45], [s * 0.1, rd + 0.09, D + 0.45], 0.24, 0.012, { roll: -s * 0.62 });
  for (const [s, a] of [[-1, 1.85], [1, 0.35]]) k.at([s * 1.38, 0.06, -D - 0.05], [0, s > 0 ? -a : a, s * 0.02], () => {
    for (let i = 0; i < 6; i++) { k.use(P); k.box(-s * (0.11 + i * 0.222), 1.33, 0, 0.212, 2.6, 0.028, { grain: 'y' }); }
    k.use({ l: 'peel', c: [0.5, 0.48, 0.42], r: 0.85 }); for (const y of [0.25, 1.33, 2.42]) k.box(-s * 0.67, y, -0.03, 1.32, 0.14, 0.024, { grain: 'x' });
    k.beam([-s * 0.06, 0.3, -0.032], [-s * 1.28, 1.28, -0.032], 0.024, 0.13); k.beam([-s * 0.06, 2.36, -0.032], [-s * 1.28, 1.4, -0.032], 0.024, 0.13);
  });
  rack(k, 0, 3.95, -D - 0.06, 1.3);
  k.warp(from, (p) => { p[0] += p[1] * 0.115 + 0.02 * p[1] * p[1] * (p[2] > 0 ? 0.6 : 0.2); p[1] -= 0.02 * Math.max(0, p[1] - 2) * smooth(-D, D, p[2]); });
  k.use({ l: 'log', c: [0.3, 0.23, 0.15] }); k.cyl([W + 2.1, -0.1, -1.6], [W + 0.28, 2.4, -1.6], 0.09, 0.08, { cap: 'end', seg: k.n(9, 5) });
  k.cyl([W + 2.2, -0.1, 1.8], [W + 0.28, 2.3, 1.8], 0.09, 0.08, { cap: 'end', seg: k.n(9, 5) }); return { W, D, H: rd };
}
/** Split-rail fence panel along X, L long, posts at both ends. */
export function railFence(k, o = {}) {
  const L = o.L ?? 2.8, r = k.r; k.use({ l: 'log', c: [0.31, 0.27, 0.21], r: 0.95, j: 0.2 });
  k.cyl([-L / 2, -0.3, 0], [-L / 2 + r.range(-0.05, 0.05), 1.22, r.range(-0.05, 0.05)], 0.075, 0.07, { cap: 'end', seg: k.n(8, 5) });
  for (const y of [0.36, 0.7, 1.04]) {
    const s = r.range(-0.06, 0.06); k.use({ l: 'log', c: [0.33, 0.29, 0.23], r: 0.95, j: 0.22 });
    k.tube([[-L / 2 - 0.12, y + s, 0.03], [0, y + s * 0.4 - 0.03, 0.045], [L / 2 + 0.12, y - s, 0.03]], 0.052, { seg: k.n(6, 4), cap: 'end', squash: [1, 0.75] });
  }
  return { box: [L / 2, 0.6, 0.07], mass: 30 };
}
export function crate(k, o = {}) {
  const r = k.r; k.use({ ...PINE, c: [0.4, 0.29, 0.17], j: 0.16 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      k.box(0, 0.05 + i * 0.105, s * 0.16, 0.5, 0.09, 0.012, { grain: 'x' }); k.box(s * 0.25, 0.05 + i * 0.105, 0, 0.012, 0.09, 0.33, { grain: 'z' });
    }
  }
  k.box(0, 0.01, 0, 0.5, 0.014, 0.32, {});
  if (o.full !== false) for (let i = 0; i < k.n(22, 8); i++) {
    k.use(paint(r.pick([[0.42, 0.04, 0.02], [0.36, 0.09, 0.02], [0.3, 0.2, 0.03]]), 0.3));
    k.ball(r.range(-0.2, 0.2), 0.27 + r.range(0, 0.05), r.range(-0.12, 0.12), 0.042, { seg: k.n(8, 5), rings: k.n(6, 4) });
  }
  return { box: [0.26, 0.17, 0.17], mass: 9 };
}
export function ladder(k, o = {}) {
  const H = o.H ?? 3; k.use({ ...PINE, c: [0.38, 0.29, 0.18] }); for (const s of [-1, 1]) k.beam([s * 0.2, 0, 0], [s * 0.15, H, 0], 0.035, 0.06);
  for (let i = 1; i < H / 0.3; i++) k.cyl([-0.2, i * 0.3, 0], [0.2, i * 0.3, 0], 0.016, 0.016, { seg: k.n(7, 4) }); return { box: [0.2, H / 2, 0.05], mass: 8 };
}
/** Weathered lumber, stickered. */
export function lumber(k) {
  const r = k.r;
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 6; i++) {
      k.use(GREY, { c: [0.3, 0.25, 0.19], j: 0.24 }); k.box(-0.62 + i * 0.25, 0.16 + j * 0.085, r.range(-0.12, 0.12), 0.235, 0.05, 3.6, { grain: 'z', ends: k.hi });
    }
    for (const z of [-1.4, 0, 1.4]) { k.use(PINE); k.box(0, 0.115 + j * 0.085, z, 1.5, 0.03, 0.04, {}); }
  }
  return { box: [0.78, 0.38, 1.85], mass: 700 };
}
/** What is left of somebody's weekend: hoops, a zip, regret. */
export function burntTent(k) {
  const r = k.r; k.use({ l: 'ground', c: [0.045, 0.042, 0.04], r: 1, j: 0 });
  k.grid(18, 3, (u, v) => {
    const a = u * TAU, q = (1 - v) * (1.9 + 0.35 * noise2(Math.cos(a) * 2, Math.sin(a) * 2)); return [Math.cos(a) * q, 0.02 + 0.03 * v, Math.sin(a) * q];
  }, { wrap: true, flip: true });
  k.use(IRON, { c: [0.1, 0.085, 0.08] });
  for (const [a, h, w, lean] of [[0.5, 1.2, 1.25, 0.3], [2.2, 0.8, 1.2, -0.7]]) k.tube([...Array(k.n(15, 7))].map((_, i, q) => {
    const t = (i / (q.length - 1)) * Math.PI, x = Math.cos(t) * w, y = Math.sin(t) * h; return [Math.cos(a) * x + y * lean * 0.5, y, Math.sin(a) * x + y * lean];
  }), 0.012, { seg: 5 });
  k.use({ l: 'nylon', c: [0.05, 0.04, 0.035], r: 0.95 });
  for (let i = 0; i < 5; i++) {
    const x = r.range(-1.1, 1.1), z = r.range(-1.1, 1.1), a = r.range(0, 6);
    k.grid(4, 3, (u, v) => [x + Math.cos(a) * (u - 0.5) * 0.7 - Math.sin(a) * v * 0.5, 0.05 + 0.13 * Math.max(0, noise2(u * 3 + i, v * 3)),
      z + Math.sin(a) * (u - 0.5) * 0.7 + Math.cos(a) * v * 0.5], { two: 0.01, flip: true });
  }
  return { box: [1.2, 0.5, 1.2], mass: 5 };
}
export function bench(k) {
  k.use(CONC); for (const x of [-0.65, 0.65]) k.box(x, 0.2, 0, 0.12, 0.42, 0.38, { bevel: 0.02 }); k.use(GREY);
  for (const z of [-0.13, 0.03, 0.19]) k.box(0, 0.44, z - 0.03, 1.8, 0.05, 0.145, { grain: 'x', bevel: 0.008 }); return { box: [0.9, 0.24, 0.24], mass: 120 };
}
export function cairn(k) {
  const r = k.r; let y = 0;
  for (let i = 0; i < 6; i++) {
    const s = 0.3 - i * 0.042; k.use(STONE); k.rock(r.range(-0.03, 0.03), y + s * 0.38, r.range(-0.03, 0.03), [s, s * 0.42, s * 0.9], i + 11, 0.12); y += s * 0.68;
  }
  return { box: [0.28, 0.5, 0.28], mass: 160 };
}
