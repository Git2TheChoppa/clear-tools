// Everything smaller than a tent: lunch, signs, cones, mailboxes, boats and their paddles, hunting kit, a gnome. Models face -Z, origin on the ground.
import { curve } from './kit.js';
import { SIGN } from './signs.js';
import { ALU, DARK, IRON, PINE, GREY, ROPE, TINT } from './camp.js';
import { clamp, lerp, smooth, noise2 } from '../../core/math.js';

const TAU = Math.PI * 2, paint = (c, r = 0.45, o) => ({ l: 'paint', c, r, j: 0.04, ...o }), PIC = (r = 0.6, o) => ({ l: 'paint', c: [0.5, 0.5, 0.5], r, j: 0, ...o });

// --- lunch at the log ---
/** The big fallen pine Gary sits on, runs along X. A bench for years: silver wood where the bark has come off, moss where nobody sits. */
export function bigLog(k) {
  const L = 2.9, R = 0.3, BARK = { l: 'bark', c: [0.165, 0.135, 0.108], r: 0.97, s: 1.35 }, WOOD = { l: 'log', c: [0.33, 0.29, 0.235], r: 0.9 },
    rad = (t) => lerp(R, R * 0.8, t) * (1 + 0.05 * Math.sin(t * 5 + 1) + 0.025 * Math.sin(t * 17)), Y = (t) => R * 0.88 + 0.03 * Math.sin(t * 6),
    Z = (t) => 0.05 * Math.sin(t * 4), from = k.nv;
  k.use(k.hi ? WOOD : BARK);
  k.tube([...Array(k.n(12, 5))].map((_, i, q) => { const t = i / (q.length - 1); return [lerp(-L, L, t), Y(t), Z(t)]; }), rad, { seg: k.n(20, 9), cap: 'end' });
  // bark in slabs, [from, to] along the log and [from, to] around it (0 = up, + = the side it faces), edges ragged and lifting
  if (k.hi) {
    k.use(BARK);
    for (const [n, [x0, x1, a0, a1]] of [[-2.9, -1.45, -2.9, 2.6], [-1.6, 1.0, 1.0, 2.9], [-1.5, 0.5, -2.8, -0.85], [1.05, 2.88, -2.5, 2.8],
      [0.6, 1.25, -1.5, -0.35]].entries()) k.grid(Math.max(4, Math.round((x1 - x0) * 7)), 12, (u, v) => {
      const x = clamp(lerp(x0, x1, u) + (u === 0 || u === 1 ? 0.13 * noise2(v * 9, n * 3.1) : 0), -L, L),
        a = lerp(a0, a1, v) + (v === 0 || v === 1 ? 0.24 * noise2(u * (x1 - x0) * 4.3, n * 7.7 + v) : 0), t = (x + L) / (2 * L),
        e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, q = rad(t) + 0.018 + 0.016 * e ** 6;
      return [x, Y(t) + Math.cos(a) * q, Z(t) - Math.sin(a) * q];
    }, { two: 0.016 });
  }
  k.paint(from, (x, y, z, nx, ny, nz, c) => {
    const worn = smooth(0.85, 0.2, Math.abs(x - 0.1)) * smooth(0.55, 0.95, ny),
      moss = smooth(0.2, 0.7, ny + 0.5 * noise2(x * 2.1, z * 3) - 0.4) * (1 - worn) * smooth(0.7, 1.3, Math.abs(x)), damp = smooth(0.2, 0.0, y) * 0.5;
    c.c = c.c.map((v, i) => lerp(lerp(v, [0.4, 0.32, 0.225][i], worn * 0.8), [0.075, 0.105, 0.03][i], moss * 0.85) * (1 - damp));
  });
  k.use(WOOD);
  for (const [x, a, len, r] of [[-1.7, 0.5, 0.2, 0.06], [1.3, 2.6, 0.14, 0.055], [2.2, 0.9, 0.24, 0.05], [-0.95, 2.8, 0.1, 0.05]])
    k.tube([[x, R * 0.9 + Math.sin(a) * R * 0.8, Math.cos(a) * R * 0.8], [x + 0.06, R * 0.9 + Math.sin(a) * (R + len), Math.cos(a) * (R + len)]],
    (t) => r * (1 - 0.35 * t), { seg: k.n(8, 5), cap: 'end' });
  return { box: [L, R, R], mass: 380 };
}
export function lunchbox(k) {
  k.use(paint([0.34, 0.03, 0.025], 0.35, { m: 0.15, g: 0.12 })); k.box(0, 0.07, 0, 0.27, 0.14, 0.13, { bevel: 0.012 });
  k.at([0, 0.14, 0], [0, 0, 0], () => k.extrude([...Array(9)].map((_, i) => {
    const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.135, Math.sin(a) * 0.065];
  }), 0.13, { bevel: 0.008 }));
  k.use(ALU); for (const x of [-0.08, 0.08]) k.box(x, 0.14, -0.068, 0.022, 0.034, 0.008, {});
  k.tube([[-0.04, 0.2, 0], [-0.035, 0.225, 0], [0.035, 0.225, 0], [0.04, 0.2, 0]], 0.006, { seg: 5 }); bread(k, 0.32, 0.0, 0.05);
  return { box: [0.14, 0.11, 0.07], mass: 1.2 };
}
export const sandwich = (k) => bread(k, 0, 0, 0);
function bread(k, x, y, z) {
  k.use(paint([0.72, 0.7, 0.64], 0.9)); k.box(x, y + 0.003, z, 0.22, 0.004, 0.2, { rot: [0, 0.3, 0] });
  k.at([x, y + 0.008, z], [0, 0.4, 0], () => {
    const T = [[-0.07, -0.04], [0.07, -0.04], [0, 0.07]];
    k.at([0, 0.014, 0], [-Math.PI / 2, 0, 0], () => { k.use({ l: 'rock', c: [0.52, 0.33, 0.15], r: 0.95 }); k.extrude(T, 0.022, { bevel: 0.004 }); });
    k.at([0, 0.03, 0], [-Math.PI / 2, 0, 0], () => {
      k.use(paint([0.16, 0.32, 0.05], 0.7)); k.extrude(T.map(([a, b]) => [a * 1.08, b * 1.08]), 0.006, {}); k.use(paint([0.52, 0.2, 0.14], 0.5));
      k.at([0, 0, 0.006], 0, () => k.extrude(T.map(([a, b]) => [a * 1.02, b * 1.02]), 0.006, {}));
    });
    k.at([0, 0.052, 0], [-Math.PI / 2, 0, 0.05], () => { k.use({ l: 'rock', c: [0.55, 0.36, 0.17], r: 0.95 }); k.extrude(T, 0.022, { bevel: 0.004 }); });
  });
  return { mass: 0.2 };
}
export function thermos(k) {
  k.use(paint([0.035, 0.10, 0.07], 0.32, { g: 0.1 })); k.lathe([[0, 0], [0.043, 0], [0.045, 0.012], [0.045, 0.2], [0.036, 0.225]], { seg: k.n(18, 8) });
  k.use(ALU, { r: 0.25 }); k.lathe([[0.046, 0.02], [0.0468, 0.03], [0.046, 0.04]], { seg: k.n(18, 8) });
  k.lathe([[0.037, 0.222], [0.037, 0.28], [0.03, 0.288], [0, 0.288]], { seg: k.n(18, 8) });
  k.lathe([[0, 0], [0.028, 0], [0.034, 0.05], [0.031, 0.05], [0.026, 0.008], [0, 0.008]], { at: [0.12, 0, 0.05], seg: k.n(14, 7) });
  k.use(paint([0.05, 0.025, 0.012], 0.1)); k.cyl([0.12, 0.02, 0.05], [0.12, 0.036, 0.05], 0.029, 0.03, { seg: 12 }); return { box: [0.05, 0.14, 0.05], mass: 0.8 };
}
/** Folded newspaper lying flat, headline up. */
export function newspaper(k) {
  k.use(PIC(0.95)); k.at([0, 0.016, 0], [-Math.PI / 2, 0, 0], () => { k.picture([SIGN.paper[0], SIGN.paper[1], SIGN.paper[2], 224, 160], 0.3, 0.22); });
  k.use(paint([0.6, 0.58, 0.52], 0.95)); k.box(0, 0.008, 0, 0.3, 0.014, 0.22, {}); k.box(0.008, 0.004, 0.005, 0.3, 0.006, 0.215, {});
  return { box: [0.15, 0.02, 0.11], mass: 0.2 };
}

// --- along the road ---
/** Road sign on a galvanised post. o: {pic, w, h, shape 'diamond'|'rect', y, dent} */
export function sign(k, o) {
  const { pic, w = 0.75, h = 0.75, y = 1.95 } = o, post = o.post || 'steel';
  if (post === 'steel') {
    k.use(ALU, { r: 0.55, m: 0.7, g: 0.1 }); k.beam([0, -0.2, 0.03], [0, y + h * 0.42, 0.03], 0.055, 0.03);
    if (k.hi) { k.use(DARK); for (let i = 0; i < 14; i++) k.box(0, 0.25 + i * 0.13, 0.0143, 0.011, 0.011, 0.002, {}); }
  } else {
    k.use({ l: 'log', c: [0.32, 0.24, 0.16] });
    for (const x of o.posts || [0]) k.cyl([x, -0.2, 0.06], [x, y + h * 0.5 + 0.06, 0.06], 0.05, 0.045, { cap: 'end', seg: k.n(10, 6) });
  }
  const out = o.shape === 'diamond' ? [[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]].flatMap((p, i, q) => {
    const a = q[(i + 3) % 4], b = q[(i + 1) % 4]; return [[lerp(p[0], a[0], 0.07), lerp(p[1], a[1], 0.07)], [lerp(p[0], b[0], 0.07), lerp(p[1], b[1], 0.07)]];
  }) : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  k.at([0, y, 0], [0, Math.PI, 0], () => {
    if (post === 'steel') k.use(ALU, { r: 0.5, m: 0.75 }); else k.use(GREY); k.extrude(out, post === 'steel' ? 0.006 : 0.03, { bevel: 0.002, faces: 'fs' });
    k.use(PIC(post === 'steel' ? 0.4 : 0.85)); k.at([0, 0, post === 'steel' ? 0.0045 : 0.0165], 0, () => k.picture(SIGN[pic], w, h, { outline: out }));
  });
  return { box: [Math.max(0.12, w * 0.4), (y + h / 2) / 2, 0.06], mass: 12, h: y };
}
export function cone(k) {
  k.use(paint([0.8, 0.13, 0.012], 0.5, { g: 0.2 })); k.rbox(0, 0.02, 0, 0.36, 0.04, 0.36, 0.018, { seg: 1 }); const s = k.n(18, 8);
  k.lathe([[0.135, 0.035], [0.105, 0.2]], { seg: s }); k.lathe([[0.079, 0.35], [0.066, 0.42]], { seg: s });
  k.lathe([[0.043, 0.55], [0.024, 0.66], [0.016, 0.665], [0.012, 0.6]], { seg: s }); k.use(paint([0.78, 0.77, 0.73], 0.3, { g: 0.1 }));
  k.lathe([[0.1055, 0.2], [0.0795, 0.35]], { seg: s }); k.lathe([[0.0665, 0.42], [0.0435, 0.55]], { seg: s }); return { box: [0.17, 0.33, 0.17], mass: 3 };
}
/** Striped barricade with a blinking lamp (instance power). */
export function barrier(k) {
  for (const x of [-0.62, 0.62]) { k.use(ALU, { r: 0.6, g: 0.15 }); k.beam([x, 0, -0.32], [x, 1.0, 0], 0.04, 0.04); k.beam([x, 0, 0.32], [x, 1.0, 0], 0.04, 0.04); }
  for (const [y, z] of [[0.92, -0.055], [0.55, -0.18]]) for (let i = 0; i < 10; i++) {
    k.use(paint(i % 2 ? [0.8, 0.14, 0.012] : [0.76, 0.75, 0.7], 0.4, { g: 0.15, j: 0 })); const x = -0.72 + i * 0.16, d = 0.07;
    k.at([0, y, z], [0, Math.PI, 0], () => k.extrude([[-(x + d + 0.0), -0.1], [-(x + 0.0 - 0.09), -0.1], [-(x + 0.09 - 0.09), 0.1], [-(x + d + 0.09), 0.1]].map(([a,
      b]) => [clamp(a, -0.78, 0.78), b]), 0.022, {}));
  }
  k.use(paint([0.7, 0.45, 0.03], 0.5)); k.box(0.45, 1.1, -0.03, 0.14, 0.14, 0.08, { bevel: 0.012 }); k.use(paint([0.95, 0.3, 0.015], 0.2, { e: 1 }));
  k.at([0.45, 1.24, -0.03], [Math.PI / 2, 0, 0], () => k.lathe([[0, -0.045], [0.07, -0.035], [0.085, 0], [0.07, 0.035], [0, 0.045]], { seg: k.n(16, 8) }));
  return { box: [0.75, 0.55, 0.3], mass: 16 };
}
/** Rural mailbox, flag up. Tinted. */
export function mailbox(k, o = {}) {
  k.use({ l: 'log', c: [0.3, 0.23, 0.16] }); k.cyl([0, -0.2, 0.1], [0, 1.06, 0.1], 0.055, 0.05, { cap: 'end' }); k.use(GREY);
  k.box(0, 1.07, 0.0, 0.16, 0.035, 0.5, { bevel: 0.006 });
  const arch = (w, h) => [[-w, 0], [w, 0], ...[...Array(k.n(9, 5))].map((_, i, q) => {
    const a = (i / (q.length - 1)) * Math.PI; return [Math.cos(a) * w, h + Math.sin(a) * w];
  })];
  k.use(TINT, { m: 0.25, g: 0.22, r: 0.5 });
  k.at([0, 1.09, 0], 0, () => {
    k.extrude(arch(0.095, 0.1), 0.46, { bevel: 0.006 }); k.at([0, 0, -0.236], [o.open ? 0.9 : 0, 0, 0], () => k.extrude(arch(0.1, 0.1), 0.014, { bevel: 0.003 }));
  });
  k.use(paint([0.5, 0.02, 0.015], 0.4)); k.box(0.105, 1.25, 0.02, 0.008, 0.14, 0.02, {}); k.box(0.105, 1.31, -0.02, 0.008, 0.05, 0.09, {});
  return { box: [0.14, 0.7, 0.24], mass: 9 };
}
export function guardRail(k, o = {}) {
  const L = o.L ?? 4, n = Math.round(L / 2); k.use({ l: 'galv', c: [0.5, 0.5, 0.5], r: 0.5, m: 0.8, s: 0.6 });
  for (let i = 0; i <= n; i++) k.box(-L / 2 + (i * L) / n, 0.36, 0.05, 0.12, 0.86, 0.1, { bevel: 0.006 });
  const prof = [[-0.15, 0], [-0.1, -0.045], [-0.05, -0.045], [0, 0], [0.05, -0.045], [0.1, -0.045], [0.15, 0]];
  k.use({ l: 'paint', c: [0.36, 0.36, 0.35], r: 0.5, m: 0.55, g: 0.32 });
  k.grid(1, 6, (u, v) => { const p = prof[Math.round(v * 6)]; return [lerp(-L / 2 - 0.1, L / 2 + 0.1, u), 0.62 + p[0], p[1] - 0.03]; }, { two: 0.004, flip: true });
  return { box: [L / 2, 0.4, 0.08], mass: 90 };
}

// --- water ---
export function canoe(k) { // an old red one, 4.6 m, bow at -Z
  const L = 2.3, s = k.n(26, 10), m = k.n(12, 6), P = (u, v) => {
    const t = u * 2 - 1, w = 0.44 * Math.pow(1 - Math.abs(t) ** 2.4, 0.75), rise = 0.24 * Math.abs(t) ** 5, h = 0.36 + rise, a = (v * 2 - 1) * Math.PI / 2,
      q = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.75), c = Math.pow(Math.max(0, Math.cos(a)), 0.55);
    return [q * w, h - c * (h - 0.02 - 0.1 * Math.abs(t) ** 8), t * L * (1 - 0.02 * c * Math.abs(t))];
  };
  k.use(TINT, { r: 0.38, g: 0.12 }); k.grid(s, m, P, { two: 0.02, flip: true, inner: { l: 'wood', c: [0.42, 0.28, 0.15], in: 0.4, tint: 0, r: 0.6 } });
  k.use({ ...PINE, c: [0.36, 0.22, 0.11] }); for (const v of [0, 1]) k.tube([...Array(s + 1)].map((_, i) => P(i / s, v)), 0.016, { seg: k.n(6, 4) });
  for (const [z, w] of [[-1.25, 0.32], [1.35, 0.3], [0, 0.42]]) k.box(0, 0.33, z, w * 2, 0.02, z ? 0.24 : 0.06, { bevel: 0.006, grain: 'x' });
  if (k.hi) for (let i = 1; i < 16; i++) {
    const u = i / 16;
    k.tube([...Array(7)].map((_, j) => { const p = P(u, 0.06 + (j / 6) * 0.88); p[1] += 0.022; p[0] *= 0.95; return p; }), 0.011, { seg: 4, squash: [1.6, 0.6] });
  }
  paddle(k, 0.12, 0.09, 0.2, 0.14); return { box: [0.42, 0.25, 2.2], mass: 32 };
}
export function paddle(k, x = 0, y = 0, z = 0, a = 0) {
  k.at([x, y, z], [0, a, 0], () => {
    k.use({ ...PINE, c: [0.5, 0.33, 0.17], r: 0.5 }); k.cyl([0, 0.015, -0.55], [0, 0.015, 0.5], 0.015, 0.015, { seg: k.n(8, 5) });
    k.box(0, 0.015, -0.56, 0.1, 0.028, 0.035, { bevel: 0.01 });
    k.at([0, 0.015, 0.72], [Math.PI / 2, 0, 0], () => k.extrude([[-0.015, -0.24], [0.015, -0.24], [0.075, -0.1], [0.085, 0.12], [0.05, 0.22], [-0.05, 0.22],
      [-0.085, 0.12], [-0.075, -0.1]], 0.014, { bevel: 0.004 }));
  });
  return { mass: 1 };
}
export function rowboat(k) { // clinker dinghy, bow at -Z
  const L = 1.75, s = k.n(18, 8), P = (u, v, o = 0) => {
    const t = u, w = 0.68 * Math.pow(Math.sin(Math.min(1, 0.08 + t * 0.92) * Math.PI * 0.56), 0.8), h = 0.5 + 0.14 * (1 - t) ** 3, z = lerp(-L, L, t), a = v,
      q = Math.pow(a, 0.62);
    return [(w * q + o), 0.05 + (h - 0.05) * Math.pow(a, 1.9) + 0.1 * (1 - t) ** 6 * (1 - a), z + (1 - a) * 0.28 * (1 - t) ** 3];
  };
  k.mirror(() => {
    for (let i = 0; i < 5; i++) {
      k.use({ l: 'peel', c: [0.4, 0.42, 0.38], r: 0.7, g: 0.08 });
      k.grid(s, 1, (u, v) => {
        const p = P(u, lerp(i, i + 1.12, v) / 5); p[0] += (1 - v) * 0.014; return p;
      }, { two: 0.014, flip: true, inner: { l: 'wood', c: [0.34, 0.25, 0.15], in: 0.3 } });
    }
    k.use({ ...PINE, c: [0.4, 0.27, 0.15] }); k.tube([...Array(s + 1)].map((_, i) => P(i / s, 1)), 0.026, { seg: k.n(6, 4) });
  });
  k.use({ l: 'peel', c: [0.36, 0.38, 0.34] });
  k.at([0, 0, L], 0, () => k.extrude([[-0.62, 0.5], [-0.5, 0.2], [-0.25, 0.07], [0, 0.05], [0.25, 0.07], [0.5, 0.2], [0.62, 0.5], [0, 0.53]], 0.03, {}));
  k.use({ ...PINE, c: [0.4, 0.28, 0.16] });
  for (const [z, w] of [[-0.75, 0.94], [0.15, 1.24], [1.2, 1.2]]) k.box(0, 0.33, z, w, 0.025, 0.24, { grain: 'x', bevel: 0.006 }); k.box(0, 0.05, 0, 0.06, 0.04, 2.9, {});
  for (const x of [-0.3, 0.34]) {
    k.use({ ...PINE, c: [0.48, 0.34, 0.2] }); k.cyl([x, 0.37, -1.2], [x + 0.03, 0.37, 1.1], 0.022, 0.02, { seg: k.n(8, 5) });
    k.box(x + 0.035, 0.37, 1.35, 0.12, 0.018, 0.55, { bevel: 0.006 });
  }
  k.use(ROPE);
  k.tube(curve([[0, 0.6, -1.7], [0.1, 0.42, -1.5], [0.2, 0.36, -1.3], [0.0, 0.36, -1.15], [-0.15, 0.36, -1.3], [0.05, 0.37, -1.45]], k.n(5, 2)), 0.011, { seg: 5 });
  return { box: [0.62, 0.3, 1.7], mass: 60 };
}
/** Inflatable duck ring, very proud. */
export function duck(k) {
  k.use(paint([0.86, 0.62, 0.02], 0.28, { tr: 0.35 })); const s = k.n(26, 12);
  k.at([0, 0.17, 0], [0, 0, 0], () => k.tube([...Array(s)].map((_, i) => {
    const a = (i / s) * TAU; return [Math.cos(a) * 0.38, 0, Math.sin(a) * 0.42];
  }), 0.165, { closed: true, seg: k.n(14, 7), up: [0, 1, 0] }));
  k.ball(0, 0.56, -0.44, [0.165, 0.165, 0.175], { seg: k.n(16, 8), rings: k.n(11, 6) });
  k.tube([[0, 0.24, -0.44], [0, 0.36, -0.47], [0, 0.5, -0.45]], (t) => 0.13 - 0.02 * Math.sin(t * 3), { seg: k.n(12, 6), cap: '' });
  k.tube([[0, 0.22, 0.45], [0, 0.34, 0.62], [0, 0.42, 0.68]], (t) => 0.1 * (1 - t * 0.85), { seg: k.n(10, 5), cap: 'round' }); k.use(paint([0.8, 0.16, 0.01], 0.3));
  k.at([0, 0.53, -0.6], [0.12, 0, 0], () => {
    k.ball(0, 0.015, -0.05, [0.075, 0.022, 0.1], { seg: k.n(10, 6), rings: 5 }); k.ball(0, -0.02, -0.035, [0.065, 0.018, 0.075], { seg: k.n(10, 6), rings: 5 });
  });
  for (const x of [-1, 1]) {
    k.use(paint([0.8, 0.8, 0.78], 0.3)); k.ball(x * 0.1, 0.62, -0.555, [0.036, 0.046, 0.03], { seg: 8, rings: 6 }); k.use(paint([0.01, 0.01, 0.012], 0.2));
    k.ball(x * 0.108, 0.622, -0.578, [0.018, 0.026, 0.016], { seg: 7, rings: 5 });
  }
  return { box: [0.52, 0.34, 0.6], mass: 1.2 };
}
export function lifeRing(k) {
  for (let i = 0; i < 4; i++) {
    k.use(paint([0.72, 0.06, 0.02], 0.5));
    const f = (a0, a1) => k.tube([...Array(7)].map((_, j) => {
      const a = lerp(a0, a1, j / 6); return [Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0];
    }), 0.062, { seg: k.n(10, 5), up: [0, 0, 1], cap: '' });
    f((i / 4) * TAU, ((i + 0.72) / 4) * TAU); k.use(paint([0.76, 0.75, 0.7], 0.5)); f(((i + 0.72) / 4) * TAU, ((i + 1) / 4) * TAU);
  }
  return { mass: 2 };
}

// --- in the woods ---
/** Ladder stand strapped to a trunk that stands at +Z. Platform at 5 m. Origin at the foot of the trunk. */
export function standLadder(k) {
  k.use(paint([0.045, 0.055, 0.035], 0.7, { g: 0.12 })); const z0 = -1.55, z1 = -0.72, H = 4.95;
  k.mirror(() => k.tube([[0.2, 0, z0], [0.2, H, z1], [0.2, H + 0.1, z1]], 0.021, { seg: k.n(7, 4) }));
  for (let i = 1; i < 16; i++) { const t = i / 16; k.tube([[-0.2, H * t, lerp(z0, z1, t)], [0.2, H * t, lerp(z0, z1, t)]], 0.015, { seg: k.n(6, 4) }); }
  k.tube([[0, H * 0.52, lerp(z0, z1, 0.52)], [0, H * 0.54, -0.2]], 0.016, { seg: 5 }); return { box: [0.25, 2.5, 0.2], mass: 30 };
}
export function standSeat(k) { // origin at the platform centre, trunk behind at +Z
  k.use(paint([0.045, 0.055, 0.035], 0.7, { g: 0.1 })); k.mirror(() => k.tube([[0.4, 0, -0.5], [0.4, 0, 0.42]], 0.02, { seg: k.n(6, 4) }));
  for (const z of [-0.5, 0.42]) k.tube([[-0.4, 0, z], [0.4, 0, z]], 0.02, { seg: k.n(6, 4) });
  for (let i = 0; i < k.n(11, 4); i++) { const z = lerp(-0.46, 0.38, i / (k.n(11, 4) - 1)); k.box(0, 0.0, z, 0.78, 0.008, k.n(0.03, 0.1), {}); }
  k.mirror(() => {
    k.tube([[0.4, 0, 0.1], [0.42, 0.95, 0.05], [0.42, 0.98, -0.42]], 0.018, { seg: k.n(6, 4) });
    k.tube([[0.4, 0, -0.48], [0.42, 0.98, -0.42]], 0.018, { seg: k.n(6, 4) });
  });
  k.tube([[-0.42, 0.98, -0.42], [0.42, 0.98, -0.42]], 0.02, { seg: k.n(6, 4) }); k.use({ l: 'canvas', c: [0.11, 0.115, 0.06] });
  k.rbox(0, 0.5, 0.2, 0.46, 0.08, 0.36, 0.035); k.use(paint([0.045, 0.055, 0.035], 0.7)); k.mirror(() => k.tube([[0.2, 0, 0.3], [0.2, 0.47, 0.3]], 0.015, { seg: 5 }));
  k.box(0, 0.75, 0.38, 0.4, 0.3, 0.02, { bevel: 0.006 }); k.use({ l: 'web', c: [0.5, 0.26, 0.03] });
  k.tube([...Array(k.n(14, 7))].map((_, i, q) => {
    const a = (i / (q.length - 1)) * TAU; return [Math.cos(a) * 0.3, 0.72, 0.72 + Math.sin(a) * 0.3];
  }), 0.024, { seg: 4, squash: [0.3, 1], cap: '' });
  const q = k.cut; q.use({ l: 'cut', c: [0.42, 0.42, 0.42], r: 0.95, flex: 0.05 });
  const sheet = (a, b, y0, y1, u0, u1) => {
    const R = SIGN.camo, B = q.nv, U = (t) => (R[1] + 1 + t * (R[3] - 2)) / 512, V = (t) => 1 - (R[2] + 1 + (1 - t) * (R[4] - 2)) / 512;
    const n = [-(b[1] - a[1]), 0, b[0] - a[0]];
    for (const [p, y, u, v] of [[a, y0, u0, 0], [b, y0, u1, 0], [b, y1, u1, 0.9], [a, y1, u0, 0.9]]) q.vert(p[0], y, p[1], n[0], 0.3, n[2], U(u), V(v));
    q.quad(B, B + 1, B + 2, B + 3);
  };
  sheet([-0.43, -0.45], [0.43, -0.45], -0.06, 0.96, 0, 0.9); sheet([0.43, -0.45], [0.43, 0.1], -0.04, 0.95, 0.4, 1);
  sheet([-0.43, 0.1], [-0.43, -0.45], -0.04, 0.95, 0, 0.6); return { box: [0.42, 0.1, 0.5], mass: 28 }; }
/** Trail camera strapped to a trunk at +Z. o.r trunk radius. Origin at strap height. */
export function trailCam(k, o = {}) {
  const R = o.r ?? 0.2; k.use(paint([0.09, 0.085, 0.05], 0.7, { g: 0.1 })); k.rbox(0, 0, -R - 0.045, 0.1, 0.145, 0.075, 0.014, { seg: k.n(2, 1) });
  k.use(DARK, { r: 0.15 }); k.cyl([0, 0.03, -R - 0.08], [0, 0.03, -R - 0.092], 0.016, 0.014, { seg: k.n(12, 6) }); k.box(0, -0.032, -R - 0.084, 0.062, 0.03, 0.006, {});
  k.use(paint([0.8, 0.02, 0.01], 0.3, { e: 0.6 })); k.ball(0.033, 0.045, -R - 0.084, 0.0045, { seg: 5, rings: 4 }); k.use({ l: 'web', c: [0.1, 0.12, 0.05] });
  k.tube([...Array(k.n(16, 8))].map((_, i, q) => {
    const a = (i / (q.length - 1)) * TAU; return [Math.sin(a) * (R + 0.012), 0, -Math.cos(a) * (R + 0.012)];
  }), 0.018, { seg: 4, squash: [0.25, 1], cap: '' });
  return { mass: 0.6 };
}
export function tire(k) {
  const s = k.n(30, 14), P = [[-0.1, 0.19], [-0.108, 0.26], [-0.095, 0.33], [-0.055, 0.352], [0, 0.355], [0.055, 0.352], [0.095, 0.33], [0.108, 0.26], [0.1, 0.19]];
  k.use(paint([0.024, 0.024, 0.024], 0.85, { g: 0.25 }));
  k.grid(s, 8, (u, v) => {
    const a = u * TAU, p = P[Math.round(v * 8)], j = Math.round(v * 8), lug = k.hi && j > 1 && j < 7 && (Math.round(u * s) + j) % 3 === 0 ? 0.008 : 0;
    return [Math.cos(a) * (p[1] - lug), Math.sin(a) * (p[1] - lug), p[0]];
  }, { wrap: true, two: 0.012, flip: true });
  return { box: [0.35, 0.35, 0.1], mass: 11 };
}
/** Foothold trap, open and waiting. */
export function apple(k) {
  k.use(paint([0.36, 0.035, 0.018], 0.32));
  k.lathe([[0, 0.012], [0.02, 0], [0.036, 0.018], [0.041, 0.042], [0.034, 0.064], [0.014, 0.072], [0, 0.062]], { seg: k.n(14, 7) });
  k.use(PINE, { c: [0.1, 0.06, 0.03] }); k.tube([[0, 0.06, 0], [0.004, 0.085, 0.002]], 0.0022, { seg: 4 }); return { box: [0.04, 0.036, 0.04], mass: 0.2 };
}
export function trap(k) {
  k.use(IRON, { c: [0.24, 0.2, 0.17], m: 0.45, r: 0.6 }); k.box(0, 0.018, 0, 0.5, 0.012, 0.05, { bevel: 0.004 });
  k.cyl([0, 0.03, 0], [0, 0.038, 0], 0.06, 0.06, { seg: k.n(14, 7) });
  for (const s of [-1, 1]) {
    const J = [...Array(k.n(13, 7))].map((_, i, q) => {
      const a = (i / (q.length - 1)) * Math.PI; return [Math.cos(a) * 0.17, 0.03 + Math.sin(a) * 0.012, s * Math.sin(a) * 0.17];
    });
    k.tube(J, 0.01, { seg: 5 });
    if (k.hi) for (let i = 1; i < 12; i++) { const p = J[i]; k.at(p, [0, -((i / 12) * Math.PI) * s, 0], () => k.lathe([[0.007, 0], [0.0005, 0.032]], { seg: 4 })); }
    k.box(s * 0.24, 0.03, 0, 0.12, 0.05, 0.035, { bevel: 0.01 });
  }
  for (let i = 0; i < k.n(9, 0); i++)
    k.at([0.33 + i * 0.03, 0.012, 0.03 * Math.sin(i * 1.3)], [i % 2 ? 1.57 : 0, 0.4 * Math.cos(i), 0], () => k.tube([...Array(8)].map((_, j) => {
    const a = (j / 8) * TAU; return [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.011];
  }), 0.0035, { closed: true, seg: 4 }));
  return { box: [0.26, 0.04, 0.18], mass: 5 };
}
/** Square bale with twine and flyaway straw. */
export function bale(k) {
  k.use({ l: 'straw', c: [0.5, 0.47, 0.42], r: 1, j: 0.06 }); k.rbox(0, 0.23, 0, 1.0, 0.45, 0.5, 0.04, { seg: k.n(3, 1) }); k.use(paint([0.5, 0.16, 0.02], 0.8));
  for (const z of [-0.13, 0.13])
    k.tube([[-0.505, 0.01, z], [-0.505, 0.45, z], [-0.46, 0.462, z], [0.46, 0.462, z], [0.505, 0.45, z], [0.505, 0.01, z]], 0.005, { seg: 4 });
  if (k.hi) {
    const q = k.cut; q.use({ l: 'cut', c: [0.5, 0.44, 0.3], r: 1 });
    for (const [p, r, w] of [[[0, 0.44, -0.255], [0.25, Math.PI, 0], 1], [[0, 0.44, 0.255], [0.25, 0, 0], 1], [[0.505, 0.44, 0], [0.2, Math.PI / 2, 0], 0.48],
      [[-0.505, 0.44, 0], [0.2, -Math.PI / 2, 0], 0.48], [[0, 0.2, -0.26], [0.1, Math.PI, 0], 1],
      [[0, 0.2, 0.26], [0.1, 0, 0], 1]]) q.at(p, r, () => q.at([0, -0.07, 0], 0, () => q.picture([SIGN.fringe[0], SIGN.fringe[1], SIGN.fringe[2], 256 * w, 64], w, 0.2)));
  }
  return { box: [0.5, 0.23, 0.25], mass: 22 };
}
/** Hunting vest, straw hands, painted smile. */
export function scarecrow(k) {
  k.use({ l: 'log', c: [0.32, 0.24, 0.16] }); k.cyl([0, -0.2, 0], [0, 1.72, 0], 0.035, 0.03, { cap: 'end', seg: k.n(8, 5) });
  k.cyl([-0.86, 1.36, 0], [0.86, 1.42, 0.02], 0.026, 0.022, { cap: 'end', seg: k.n(8, 5) });
  const body = (pts, r, sq) => k.tube(pts, r, { seg: k.n(12, 6), cap: 'round', squash: sq }); k.use({ l: 'web', c: [0.22, 0.05, 0.04], s: 0.6, r: 0.95 });
  body([[0, 0.82, 0], [0, 1.0, 0.01], [0, 1.25, 0], [0, 1.46, 0]], (t) => 0.2 + 0.03 * Math.sin(t * 5), [1.15, 0.8]);
  k.mirror(() => body([[0.12, 1.4, 0], [0.45, 1.38, 0.01], [0.76, 1.39, 0.02]], (t) => 0.085 - 0.02 * t)); k.use({ l: 'canvas', c: [0.9, 0.2, 0.01], r: 0.8 });
  k.at([0, 1.17, 0], 0, () => k.lathe([[0.232, -0.3], [0.262, -0.1], [0.25, 0.12], [0.2, 0.31]], { seg: k.n(20, 10), arc: TAU }));
  k.use({ l: 'canvas', c: [0.09, 0.12, 0.2] }); k.mirror(() => body([[0.1, 0.84, 0], [0.13, 0.5, 0.02], [0.12, 0.22, -0.01]], (t) => 0.105 - 0.015 * t));
  k.use({ l: 'canvas', c: [0.5, 0.4, 0.24], s: 0.6 }); k.ball(0, 1.68, -0.01, [0.135, 0.165, 0.14], { seg: k.n(14, 8), rings: k.n(10, 6) }); k.use(ROPE);
  k.tube([...Array(12)].map((_, i) => { const a = (i / 12) * TAU; return [Math.cos(a) * 0.085, 1.535, Math.sin(a) * 0.085]; }), 0.012, { closed: true, seg: 5 });
  k.use(DARK);
  for (const x of [-0.05, 0.05]) k.at([x, 1.71, -0.142], [0.1, 0, 0], () => { for (const a of [-0.78, 0.78]) k.box(0, 0, 0, 0.042, 0.009, 0.006, { rot: [0, 0, a] }); });
  k.tube(curve([[-0.06, 1.62, -0.132], [-0.02, 1.6, -0.143], [0.03, 1.605, -0.142], [0.065, 1.63, -0.13]], 3), 0.005, { seg: 4 });
  k.use({ l: 'canvas', c: [0.75, 0.16, 0.012], r: 0.85 });
  k.lathe([[0.146, 0], [0.15, 0.03], [0.135, 0.1], [0.07, 0.135], [0, 0.14]], { at: [0, 1.75, 0], seg: k.n(16, 8) });
  k.at([0, 1.765, -0.13], [0.2, 0, 0], () => k.extrude([[-0.1, 0], [0.1, 0], [0.08, 0.1], [-0.08, 0.1]].map(([a, b]) => [a, b - 0.05]), 0.01, {})); const q = k.cut;
  q.use({ l: 'cut', c: [0.5, 0.45, 0.32], r: 1, flex: 0.05 });
  for (const [x, y, w] of [[0.84, 1.38, 0.18], [-0.84, 1.36, 0.18], [0.12, 0.2, 0.2], [-0.12, 0.2, 0.2]]) for (const a of [0, 1.2, 2.4])
    q.at([x, y, 0.01], [0, a, Math.abs(x) > 0.5 ? (x > 0 ? 1.1 : -1.1) : 0],
    () => q.at([0, -0.06, 0], 0, () => q.picture([SIGN.fringe[0], SIGN.fringe[1] + 20, SIGN.fringe[2], 64, 64], w, 0.19)));
  return { box: [0.35, 0.95, 0.2], mass: 14 };
}
/** He has seen things. */
export function gnome(k) {
  const s = k.n(16, 8); k.use(paint([0.035, 0.09, 0.22], 0.5, { g: 0.15 })); k.lathe([[0, 0.02], [0.095, 0.03], [0.105, 0.1], [0.09, 0.19], [0.05, 0.235]], { seg: s });
  k.use(paint([0.05, 0.03, 0.018], 0.5)); for (const x of [-0.045, 0.045]) k.ball(x, 0.022, -0.05, [0.036, 0.026, 0.06], { seg: 9, rings: 6 });
  k.lathe([[0.106, 0.1], [0.109, 0.112], [0.104, 0.124]], { seg: s }); k.use(paint([0.7, 0.45, 0.08], 0.3)); k.box(0, 0.112, -0.107, 0.03, 0.026, 0.008, {});
  k.use(paint([0.62, 0.35, 0.24], 0.5)); k.ball(0, 0.272, 0, [0.06, 0.058, 0.058], { seg: k.n(12, 7), rings: 8 }); k.ball(0, 0.268, -0.062, 0.0175, { seg: 8, rings: 6 });
  k.use(paint([0.72, 0.7, 0.66], 0.8)); k.ball(0, 0.215, -0.035, [0.058, 0.08, 0.04], { seg: k.n(12, 7), rings: 8 });
  k.mirror(() => k.ball(0.02, 0.252, -0.06, [0.024, 0.01, 0.012], { seg: 7, rings: 5, rot: [0, 0, -0.3] })); k.use(paint([0.5, 0.025, 0.018], 0.45, { g: 0.08 }));
  k.lathe([[0.068, 0], [0.071, 0.012], [0.05, 0.09], [0.022, 0.19], [0, 0.225]], { at: [0, 0.295, 0.0], seg: s }); k.use(paint([0.015, 0.014, 0.014], 0.3));
  k.mirror(() => k.ball(0.023, 0.282, -0.053, [0.0075, 0.009, 0.006], { seg: 6, rings: 5 })); k.use(paint([0.035, 0.09, 0.22], 0.5));
  k.mirror(() => k.tube([[0.085, 0.2, 0], [0.115, 0.15, -0.045], [0.05, 0.185, -0.1]], 0.022, { seg: 7, cap: 'round' })); k.use(paint([0.03, 0.03, 0.032], 0.3));
  k.mirror(() => k.cyl([0.022, 0.19, -0.095], [0.022, 0.195, -0.155], 0.014, 0.018, { seg: 9 })); return { box: [0.1, 0.26, 0.1], mass: 3 };
}
/** Pop-up hide with leaves glued on. */
export function blind(k) {
  const W = 0.95, H = 1.75, r = k.r; k.use({ l: 'canvas', c: [0.25, 0.235, 0.14], r: 0.97, tr: 0.2 });
  const P = (u, v) => {
    const a = u * TAU + Math.PI / 4, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)),
      bow = 1 + 0.07 * Math.sin(v * Math.PI) * Math.cos(2 * (a - Math.PI / 4)) ** 2, q = v < 0.86 ? 1 : 1 - (v - 0.86) / 0.14;
    return [(c / m) * W * bow * (v < 0.86 ? 1 : q), v < 0.86 ? (v / 0.86) * (H - 0.18) : H - 0.18 + (1 - q * q) * 0.2, (s / m) * W * bow * (v < 0.86 ? 1 : q)];
  };
  const from = k.nv; k.grid(k.n(32, 16), k.n(12, 6), P, { two: 0.01, wrap: true, flip: true, inner: { l: 'canvas', c: [0.02, 0.02, 0.018], in: 1 } });
  k.paint(from, (x, y, z, nx, ny, nz, c) => {
    const n = noise2(x * 3.3 + 5, y * 3.1 + z * 2.7), t = noise2(z * 3.7 - 2, y * 2.9 - x * 3.1);
    if (c.c[0] > 0.05) c.c = n > 0.18 ? [0.105, 0.115, 0.06] : t > 0.2 ? [0.34, 0.275, 0.17] : c.c;
  });
  k.use(paint([0.006, 0.006, 0.006], 0.95, { in: 1 }));
  for (let i = 0; i < 3; i++) k.at([0, 0, 0], (i * Math.PI) / 2 - Math.PI / 2, () => k.rbox(0, 1.12, -W * 1.055, 0.72, 0.2, 0.012, 0.005, { seg: 1 })); const q = k.cut;
  q.use({ l: 'cut', c: [0.42, 0.42, 0.42], r: 0.95, flex: 0.08 });
  for (let i = 0; i < k.n(26, 8); i++) {
    const u = r.next(), v = r.range(0.35, 0.95), p = P(u, v), p2 = P(u + 0.01, v), a = Math.atan2(p2[0] - p[0], p2[2] - p[2]);
    q.at([p[0] * 1.03, p[1], p[2] * 1.03], [r.range(-0.4, 0.1), a + Math.PI / 2, r.range(-0.6, 0.6)],
      () => q.picture(r.chance(0.6) ? SIGN.leaves : SIGN.sprig, 0.42, 0.42));
  }
  return { box: [W, H / 2, W], mass: 9 };
}
/** Foam block with the approved sort of moose on it. */
export function target(k) {
  k.use(GREY); k.mirror(() => k.beam([0.45, 0, -0.1], [0.38, 1.55, 0.12], 0.05, 0.05)); k.beam([0, 0, 0.75], [0, 1.45, 0.16], 0.05, 0.05); bale(k);
  k.at([0, 0.46, 0.02], 0, () => bale(k));
  k.at([0, 1.15, -0.2], [0.12, Math.PI, 0], () => {
    k.use(paint([0.5, 0.42, 0.28], 0.95)); k.box(0, 0, -0.02, 0.92, 0.92, 0.03, {}); k.use(PIC(0.9)); k.picture(SIGN.target, 0.9, 0.9);
  });
  return { box: [0.5, 0.8, 0.3], mass: 40 };
}
export function backpack(k) {
  k.use({ l: 'canvas', c: [1, 1, 1], tint: 1, r: 0.9, j: 0, g: 0.1 }); k.rbox(0, 0.29, 0, 0.36, 0.54, 0.22, 0.08, { puff: 0.06 });
  k.rbox(0, 0.56, -0.015, 0.35, 0.12, 0.25, 0.055, { puff: 0.05 }); k.rbox(0, 0.2, -0.13, 0.26, 0.24, 0.1, 0.04, { puff: 0.05 });
  k.mirror(() => k.rbox(0.2, 0.17, 0, 0.08, 0.22, 0.14, 0.035)); k.use(paint([0.11, 0.07, 0.035], 0.8));
  k.mirror(() => {
    k.box(0.09, 0.43, -0.125, 0.025, 0.26, 0.008, {});
    k.tube(curve([[0.09, 0.52, 0.11], [0.12, 0.44, 0.19], [0.13, 0.26, 0.2], [0.12, 0.1, 0.12]], k.n(4, 2)), 0.02, { seg: 5, squash: [1.4, 0.4] });
  });
  k.use({ l: 'fabric', c: [0.1, 0.13, 0.17] }); k.cyl([-0.2, 0.69, 0], [0.2, 0.69, 0], 0.075, 0.075, { cap: 'round' }); return { box: [0.2, 0.36, 0.14], mass: 9 };
}
export function tripod(k) {
  k.use(DARK);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.tube([[c * 0.03, 1.22, s * 0.03], [c * 0.24, 0.62, s * 0.24]], 0.014, { seg: k.n(7, 4) });
    k.tube([[c * 0.23, 0.65, s * 0.23], [c * 0.43, 0.0, s * 0.43]], 0.009, { seg: k.n(6, 4) });
  }
  k.cyl([0, 1.08, 0], [0, 1.36, 0], 0.016, 0.016, { seg: 8 }); k.rbox(0, 1.39, 0, 0.07, 0.05, 0.07, 0.01, { seg: 1 }); k.use(paint([0.02, 0.02, 0.022], 0.35));
  k.box(0, 1.47, 0, 0.075, 0.15, 0.014, { bevel: 0.006 }); k.use(paint([0.05, 0.09, 0.14], 0.08, { e: 0.25 })); k.box(0, 1.47, 0.0075, 0.066, 0.136, 0.002, {});
  k.use(paint([0.85, 0.82, 0.78], 0.5, { e: 0.7 }));
  k.at([0, 1.47, -0.03], 0, () => k.tube([...Array(k.n(24, 10))].map((_, i, q) => {
    const a = (i / q.length) * TAU; return [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0];
  }), 0.011, { closed: true, seg: 6, up: [0, 0, 1] }));
  return { box: [0.3, 0.75, 0.3], mass: 2 };
}
/** Birch-bark moose call, laid on its side. */
export function horn(k) {
  k.use({ l: 'ply', c: [0.62, 0.52, 0.38], r: 0.85 });
  k.at([0, 0.085, 0], [0.13, 0.3, 0], () => {
    k.tube([[0, 0.0, 0.2], [0, 0, -0.2]], (t) => 0.018 + 0.066 * t, { seg: k.n(16, 8), cap: '' }); k.use({ l: 'ply', c: [0.36, 0.2, 0.1], in: 0.5 });
    k.tube([[0, 0, -0.198], [0, 0, 0.18]], (t) => 0.08 - 0.062 * t, { seg: k.n(16, 8), cap: '' }); k.use(ROPE);
    for (const [z, r] of [[-0.12, 0.071], [0.1, 0.0345]]) k.tube([...Array(12)].map((_, i) => {
      const a = (i / 12) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, z];
    }), 0.005, { closed: true, seg: 4, up: [0, 0, 1] });
  });
  return { box: [0.08, 0.08, 0.2], mass: 0.3 };
}
/** Life-size plywood cow in profile, painted side toward -Z, nose toward +X, held up by a two-by-four. */
export function doris(k) {
  const o = [[14, 118], [10, 134], [20, 148], [52, 152], [92, 142], [112, 150], [122, 166], [134, 196], [142, 250], [146, 392], [176, 392], [180, 300], [186, 252],
    [250, 250], [330, 246], [352, 262], [362, 300], [352, 340], [360, 392], [392, 392], [400, 336], [404, 290], [416, 230], [424, 170], [420, 120], [392, 96], [330, 88],
    [262, 82], [210, 64], [176, 60], [146, 76], [128, 80], [138, 52], [130, 30], [114, 34], [104, 66], [84, 70], [58, 88], [34, 104]], W = 2.35, H = W * (400 / 512),
    P = o.map(([x, y]) => [(0.44 - x / 512) * W, (1 - y / 400) * H]), [l, x0, y0, rw, rh] = SIGN.doris;
  k.at([0, 0, 0], [0, 0, 0], () => {
    k.use({ l: 'ply', c: [0.46, 0.33, 0.19], r: 0.85 }); k.extrude(P, 0.02, { faces: 'bs' }); k.use(PIC(0.62));
    k.at([0, 0, -0.0112], [0, Math.PI, 0], () => k._swap({ l, c: [0.5, 0.5, 0.5], j: 0 },
      () => k.extrude(P.map(([x, y]) => [-x, y]), 0.0001, { faces: 'b', uv: (x, y) => [(x0 + (x / W + 0.44) * rw) / 512, 1 - (y0 + (1 - y / H) * rh) / 512] })));
  });
  k.use(PINE); k.beam([0.25, 0.02, 0.95], [0.2, 1.25, 0.02], 0.09, 0.04); k.beam([-0.45, 0.02, 0.8], [-0.4, 1.0, 0.02], 0.09, 0.04);
  k.box(-0.1, 0.02, 0.5, 1.1, 0.04, 0.09, {}); return { box: [1.0, 0.8, 0.12], mass: 26, h: H };
}
export function axeStump(k) {
  k.use({ l: 'bark', c: [0.2, 0.15, 0.1] }); k.tube([[0, -0.05, 0], [0, 0.42, 0]], (t) => 0.27 - 0.03 * t, { seg: k.n(16, 8), cap: 'end' });
  k.use({ ...PINE, c: [0.46, 0.3, 0.15], r: 0.6 });
  k.tube(curve([[0.05, 0.5, 0.02], [0.22, 0.68, 0.03], [0.38, 0.8, 0.03], [0.52, 0.95, 0.04]], k.n(3, 1)), 0.016, { seg: k.n(7, 4), squash: [0.8, 1.3] });
  k.use(IRON, { c: [0.3, 0.28, 0.27], m: 0.6, r: 0.4 });
  k.at([0.045, 0.47, 0.02], [0, 0, -0.75], () => k.extrude([[-0.03, -0.09], [0.03, -0.12], [0.05, 0.04], [-0.02, 0.05]], 0.03, { bevel: 0.006 }));
  return { box: [0.27, 0.22, 0.27], mass: 60 };
}
export function drum(k, o = {}) {
  k.use(o.rust ? { l: 'rust', c: [0.6, 0.6, 0.6], r: 0.9 } : TINT, { g: 0.2 }); const R = 0.285;
  k.lathe([[0, 0.012], [R, 0.0], [R, 0.28], [R + 0.012, 0.29], [R, 0.3], [R, 0.57], [R + 0.012, 0.58], [R, 0.59], [R, 0.88], [R - 0.015, 0.88], [R - 0.02, 0.862],
    [0, 0.862]], { seg: k.n(22, 9) });
  return { box: [0.29, 0.44, 0.29], mass: 18 };
}
export function coinScope(k) {
  k.use(paint([0.16, 0.19, 0.2], 0.4, { g: 0.12, m: 0.2 }));
  k.lathe([[0, 0], [0.2, 0], [0.21, 0.03], [0.09, 0.1], [0.055, 0.2], [0.05, 0.95], [0.08, 1.02], [0.09, 1.1], [0, 1.1]], { seg: k.n(18, 8) });
  k.box(0, 1.125, 0, 0.4, 0.03, 0.09, { bevel: 0.006 }); k.mirror(() => k.box(0.185, 1.22, 0, 0.024, 0.2, 0.075, { bevel: 0.006 }));
  k.at([0, 1.3, 0], [0.06, 0, 0], () => {
    k.rbox(0, 0, 0, 0.32, 0.27, 0.34, 0.09, { seg: k.n(3, 1) });
    k.mirror(() => {
      k.use(paint([0.16, 0.19, 0.2], 0.4, { m: 0.2 })); k.cyl([0.075, 0.03, -0.14], [0.075, 0.03, -0.34], 0.062, 0.07, { seg: k.n(16, 8) });
      k.use(paint([0.05, 0.06, 0.08], 0.05, { m: 1 })); k.cyl([0.075, 0.03, -0.341], [0.075, 0.03, -0.345], 0.055, 0.055, { seg: k.n(14, 7) }); k.use(DARK);
      k.cyl([0.04, 0.05, 0.15], [0.04, 0.05, 0.22], 0.026, 0.032, { seg: 10 });
    });
    k.use(ALU); k.box(0.0, -0.08, 0.172, 0.1, 0.06, 0.012, { bevel: 0.004 }); k.use(DARK); k.box(0, -0.075, 0.179, 0.004, 0.03, 0.003, {}); k.use(ALU);
    k.tube([[-0.16, -0.02, 0.05], [-0.26, 0.0, 0.05], [-0.26, 0.09, 0.05]], 0.012, { seg: 6 });
    k.tube([[0.16, -0.02, 0.05], [0.26, 0.0, 0.05], [0.26, 0.09, 0.05]], 0.012, { seg: 6 });
  });
  return { box: [0.2, 0.75, 0.2], mass: 85 };
}
export function dish(k) {
  k.use(ALU, { r: 0.6 }); k.tube([[0, 0, 0], [0, 0.35, 0], [0, 0.42, -0.08]], 0.02, { seg: 7 });
  k.at([0, 0.52, -0.16], [0.6, 0, 0], () => {
    k.use(paint([0.5, 0.5, 0.48], 0.5, { g: 0.15 }));
    k.grid(k.n(20, 10), k.n(5, 3), (u, v) => {
      const a = u * TAU, r = v * 0.38; return [Math.cos(a) * r, Math.sin(a) * r * 1.08, 0.24 * r * r * 2.2];
    }, { two: 0.01, wrap: true, flip: true });
    k.use(DARK); k.tube([[0, -0.4, 0.07], [0, -0.2, -0.3], [0, 0.0, -0.36]], 0.01, { seg: 5 }); k.cyl([0, 0, -0.4], [0, 0, -0.3], 0.028, 0.034, { seg: 9 });
  });
  return { mass: 6 };
}
export function wreath(k) {
  const q = k.cut, r = k.r;
  for (let i = 0; i < k.n(30, 14); i++) {
    const a = (i / k.n(30, 14)) * TAU; q.use({ l: 'cut', c: [0.42, 0.45, 0.42], r: 0.95 });
    q.at([Math.cos(a) * 0.21, Math.sin(a) * 0.21, -0.03 - r.range(0, 0.03)], [r.range(-0.4, 0.4), Math.PI + r.range(-0.5, 0.5), -a + r.range(-0.5, 0.5)],
      () => q.picture(SIGN.sprig, 0.2, 0.17));
  }
  k.use(paint([0.55, 0.02, 0.02], 0.3));
  for (let i = 0; i < 9; i++) { const a = r.range(0, TAU); k.ball(Math.cos(a) * 0.21, Math.sin(a) * 0.21, -0.075, 0.017, { seg: 7, rings: 5 }); }
  k.use({ l: 'fabric', c: [0.5, 0.02, 0.02] });
  k.mirror(() => {
    k.ball(0.065, -0.2, -0.085, [0.06, 0.035, 0.02], { seg: 9, rings: 6, rot: [0, 0, 0.3] });
    k.at([0.04, -0.3, -0.08], [0, 0, 0.25], () => k.box(0, 0, 0, 0.035, 0.16, 0.006, {}));
  });
  return { box: [0.28, 0.28, 0.05], mass: 1 };
}
// --- things that burst out of other things ---
export const can = (k, o = {}) => {
  k.use(ALU, { r: 0.3 }); k.lathe([[0, 0.004], [0.025, 0], [0.032, 0.012]], { seg: 10 });
  k.lathe([[0.032, 0.108], [0.026, 0.12], [0.024, 0.116], [0, 0.116]], { seg: 10 }); k.use(paint(o.c || [0.4, 0.03, 0.025], 0.3, { m: 0.3 }));
  k.lathe([[0.0325, 0.012], [0.0325, 0.108]], { seg: 10 });
};
export const ice = (k) => { k.use(paint([0.62, 0.7, 0.75], 0.08)); k.box(0, 0.016, 0, 0.034, 0.03, 0.032, { bevel: 0.006 }); };
export const sausage = (k) => {
  k.use(paint([0.33, 0.1, 0.045], 0.35)); k.tube(curve([[-0.06, 0.016, 0], [0, 0.016, 0.012], [0.06, 0.016, 0]], 3), 0.0155, { seg: 8, cap: 'round' });
};
export const splinter = (k, o = {}) => {
  k.use(PINE, { c: o.c || [0.4, 0.3, 0.19] });
  k.poly([[-0.2, 0, 0.02], [0.05, 0, 0.026], [0.22, 0.006, 0], [0.04, 0, -0.022], [-0.18, 0, -0.018], [-0.2, 0.022, 0.014], [0.04, 0.024, 0.018], [0.04, 0.022, -0.016],
    [-0.19, 0.02, -0.014]], [[0, 4, 3, 1], [1, 3, 2], [5, 6, 7, 8], [6, 2, 7], [0, 1, 6, 5], [1, 2, 6], [3, 4, 8, 7], [2, 3, 7], [4, 0, 5, 8]]);
};
export const roll = (k) => { k.use(paint([0.8, 0.79, 0.75], 0.95)); k.lathe([[0.02, 0], [0.055, 0], [0.055, 0.1], [0.02, 0.1], [0.02, 0]], { seg: 14 }); };
export const sock = (k) => {
  k.use({ l: 'fabric', c: [0.62, 0.6, 0.54] });
  k.tube(curve([[0, 0.02, 0.1], [0, 0.02, 0], [0.02, 0.02, -0.06], [0.08, 0.02, -0.09]], 3), 0.032, { seg: 8, cap: 'round', squash: [0.55, 1] });
};
export const coal = (k) => { k.use({ l: 'rock', c: [0.03, 0.028, 0.028] }); k.rock(0, 0.02, 0, 0.026, 4); };
