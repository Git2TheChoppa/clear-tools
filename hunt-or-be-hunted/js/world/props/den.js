// Furniture for the last room you will ever hang in. Every living room is the same size; what people do with it is their own fault.
import { curve } from './kit.js';
import { SIGN } from './signs.js';
import { ALU, DARK, PINE } from './camp.js';
import { TAU, lerp, noise2, smooth } from '../../core/math.js';

const paint = (c, r = 0.5, o) => ({ l: 'paint', c, r, j: 0, ...o }), BRASS = { l: 'paint', c: [0.62, 0.42, 0.14], r: 0.28, m: 1, j: 0 },
  PIC = (r = 0.8) => ({ l: 'paint', c: [1, 1, 1], r, j: 0 });
export const DEN = { X: 3.4, Z: 5.8, H: 2.75, door: 2.15 };

/** Walls, floor, ceiling, window. The wall you hang on is at z = 0, the room runs toward -Z. o.wall, o.trim, o.floor: colours; o.boards: panelling, or false for plaster; o.rough: a tree house. */
export function shell(k, o) {
  const { X, Z, H } = DEN, r = k.r, W = o.wl || 'wood', board = { l: W, c: o.wall, r: o.gloss ?? 0.6, j: o.rough ? 0.2 : 0.09, in: 1 },
    trim = { l: 'wood', c: o.trim, r: 0.5, in: 1 };
  // floor boards, random joints
  for (let i = 0, n = 38; i < n; i++) {
    const x = lerp(-X, X, (i + 0.5) / n); let z = -r.range(0, 1.6); k.use({ l: 'wood', c: o.floor, r: o.rough ? 0.85 : 0.42, j: 0.1, in: 1 });
    if (z < -0.02) k.box(x, -0.02, z / 2, (2 * X) / n - 0.004, 0.04, -z - 0.004, { grain: 'z', bevel: 0.003 });
    while (z > -Z) {
      const l = Math.min(r.range(1.2, 2.6), Z + z); k.use({ l: 'wood', c: o.floor, r: o.rough ? 0.85 : 0.42, j: 0.1, in: 1 });
      k.box(x, -0.02, z - l / 2, (2 * X) / n - 0.004, 0.04, l - 0.004, { grain: 'z', bevel: 0.003 }); z -= l;
    }
  }
  k.use(paint([0.02, 0.014, 0.01], 1)); k.box(0, -0.06, -Z / 2, 2 * X, 0.03, Z, {});
  // walls: far wall has the window at -2.35..-1.05 and the door at 1.72..2.58
  const win = [-2.35, -1.05, 0.95, 2.05], dr = [DEN.door - 0.45, DEN.door + 0.45, 0, 2.06], bw = o.rough ? 0.19 : 0.142;
  const plank = (x, y0, y1, place) => { if (y1 - y0 < 0.03) return; k.use(board); place(x, (y0 + y1) / 2, y1 - y0, o.rough ? r.range(-0.012, 0.012) : 0); };
  const far = (x, y, h, d) => k.box(x, y, -Z + 0.01 + d, bw - (o.rough ? 0.014 : 0.003), h, 0.03, { grain: 'y', bevel: 0.007 }),
    side = (s) => (z, y, h, d) => k.box(s * (X - 0.01 + d), y, z, 0.03, h, bw - (o.rough ? 0.014 : 0.003), { grain: 'y', bevel: 0.007 });
  if (o.boards !== false) {
    for (let x = -X + bw / 2; x < X; x += bw) {
      const cut = x > win[0] - bw / 2 && x < win[1] + bw / 2 ? win : x > dr[0] - bw / 2 && x < dr[1] + bw / 2 ? dr : null;
      if (cut) { plank(x, 0, cut[2], far); plank(x, cut[3], H, far); } else plank(x, 0, H, far);
    }
    for (const s of [-1, 1]) for (let z = -bw / 2; z > -Z; z -= bw) plank(z, 0, H, side(s));
  }
  else {
    k.use(paint(o.wall, 0.92, { in: 1 })); const q = (x0, x1, y0, y1) => k.box((x0 + x1) / 2, (y0 + y1) / 2, -Z, x1 - x0, y1 - y0, 0.04, {}); q(-X, win[0], 0, H);
    q(win[0], win[1], 0, win[2]); q(win[0], win[1], win[3], H); q(win[1], dr[0], 0, H); q(dr[0], dr[1], dr[3], H); q(dr[1], X, 0, H);
    for (const s of [-1, 1]) k.box(s * X, H / 2, -Z / 2, 0.04, H, Z, {});
  }
  k.use(trim); for (const s of [-1, 1]) k.box(s * (X - 0.035), 0.06, -Z / 2, 0.02, 0.12, Z, { grain: 'z', bevel: 0.005 });
  k.box((-X + dr[0]) / 2, 0.06, -Z + 0.035, dr[0] + X, 0.12, 0.02, { bevel: 0.005 }); k.box((X + dr[1]) / 2, 0.06, -Z + 0.035, X - dr[1], 0.12, 0.02, { bevel: 0.005 });
  // ceiling and beams
  if (o.beams !== false) {
    k.use({ l: 'plank', c: o.ceil || o.wall, r: 0.8, in: 1 }); k.box(0, H + 0.02, -Z / 2, 2 * X, 0.04, Z, { grain: 'x' });
    for (const z of [-1.2, -3.0, -4.8]) {
      k.use({ l: 'log', c: o.beam || [0.16, 0.095, 0.05], r: 0.85, in: 1 }); k.box(0, H - 0.09, z, 2 * X, 0.19, 0.16, { grain: 'x', bevel: 0.018 });
    }
  } else { k.use(paint([0.6, 0.59, 0.56], 0.95, { in: 1 })); k.box(0, H + 0.02, -Z / 2, 2 * X, 0.04, Z, {}); }
  // window: night outside, snow on the sill
  const [a, b, c, d] = win, wx = (a + b) / 2, wy = (c + d) / 2, sky = k.nv; k.use(paint([0.02, 0.045, 0.13], 1, { e: 0.16 }));
  k.box(wx, wy, -Z - 0.12, b - a + 0.3, d - c + 0.3, 0.02, {});
  k.paint(sky, (x, y, z, nx, ny, nz, o) => { const t = Math.max(0, 1 - (y - c) / (d - c)); for (let i = 0; i < 3; i++) o.c[i] *= 0.7 + 2.2 * t * t; });
  for (let i = 0; i < 11; i++) {
    const x = a - 0.1 + (b - a + 0.2) * ((i * 0.618) % 1), h = r.range(0.4, 0.95), w = h * 0.2, n = 9, e = 1 + (i % 3) * 0.6;
    k.use(paint([0.008 * e, 0.014 * e, 0.024 * e], 1)); const pts = [[x, c + h, -Z - 0.1]];
    for (let q = 1; q <= n; q++) {
      const y = c + h - (h + 0.06) * (q / n), t = q / n; pts.push([x + w * t * r.range(0.75, 1.1), y, -Z - 0.1], [x + w * t * 0.62, y + 0.012, -Z - 0.1]);
      pts.unshift([x - w * t * r.range(0.75, 1.1), y, -Z - 0.1]); pts.unshift([x - w * t * 0.62, y + 0.012, -Z - 0.1]);
    }
    const from = k.nv, m = pts.length; for (const p of pts) k.vert(...p, 0, 0, 1, 0, 0);
    for (let q = 0; q < m / 2 - 1; q++) { k.tri(from + q, from + m - 1 - q, from + q + 1); k.tri(from + q + 1, from + m - 1 - q, from + m - 2 - q); }
  } // firs
  k.use(trim); for (const x of [a, b]) k.box(x, wy, -Z + 0.03, 0.09, d - c + 0.2, 0.06, { grain: 'y', bevel: 0.01 });
  for (const y of [c, d]) k.box(wx, y, -Z + 0.035, b - a + 0.22, 0.09, 0.08, { bevel: 0.01 }); k.box(wx, wy, -Z + 0.01, 0.03, d - c, 0.03, { grain: 'y' });
  k.box(wx, wy, -Z + 0.01, b - a, 0.03, 0.03, {});
  for (const x of [dr[0] - 0.045, dr[1] + 0.045]) k.box(x, 1.05, -Z + 0.03, 0.09, 2.15, 0.06, { grain: 'y', bevel: 0.01 });
  k.box(DEN.door, 2.11, -Z + 0.03, 1.08, 0.1, 0.06, { bevel: 0.01 });
  k.use(paint([0.012, 0.011, 0.01], 1)); k.box(DEN.door, 1.03, -Z - 0.3, 1.0, 2.1, 0.02, {}); // the dark hall
  if (o.curtain) for (const s of [-1, 1]) {
    k.use({ l: 'fabric', c: o.curtain, r: 0.95, in: 1, tr: 0.5 }); const x0 = wx + s * 0.86;
    k.grid(22, 6, (u, v) => {
      const g = 1 - 0.32 * Math.exp(-(((v - 0.42) / 0.16) ** 2));
      return [x0 - s * 0.02 + (u - 0.5) * 0.44 * g, lerp(0.62, 2.24, v), -Z + 0.11 + 0.028 * Math.sin(u * 26 + v)];
    }, { two: 0.008 });
    k.use(BRASS, { r: 0.4 });
  }
  if (o.curtain) k.cyl([wx - 1.15, 2.25, -Z + 0.11], [wx + 1.15, 2.25, -Z + 0.11], 0.013, 0.013, { seg: 7 });
  k.use(paint([0.7, 0.68, 0.62], 0.4)); k.box(DEN.door - 0.66, 1.18, -Z + 0.035, 0.075, 0.12, 0.012, { bevel: 0.004 });
  k.box(DEN.door - 0.66, 1.18, -Z + 0.045, 0.012, 0.03, 0.02, { bevel: 0.003 });
}
/** Hinge at the origin, the door runs along +X. */
export function innerDoor(k, o) {
  k.use({ l: 'wood', c: o.c, r: 0.5, in: 1 }); k.box(0.44, 1.02, 0, 0.88, 2.03, 0.035, { grain: 'y', bevel: 0.005 });
  for (const y of [0.52, 1.5]) for (const s of [-1, 1]) for (const z of [-1, 1])
    k.box(0.44 + s * 0.19, y, z * 0.02, 0.27, y < 1 ? 0.72 : 0.78, 0.012, { grain: 'y', bevel: 0.006 });
  k.use(BRASS);
  for (const z of [-1, 1]) { k.cyl([0.82, 1.0, z * 0.02], [0.82, 1.0, z * 0.06], 0.012, 0.012, { seg: 8 }); k.ball(0.82, 1.0, z * 0.075, 0.028, { seg: 12, rings: 8 }); }
}

/** Three-seater facing -Z, seat at 0.45 m. o.c: cloth, o.l: its texture, o.sag 0..1: how many winters. */
export function sofa(k, o) {
  const W = o.W ?? 2.1, sag = o.sag ?? 0.6, C = { l: o.l || 'fabric', c: o.c, r: o.r ?? 0.95, in: 1, j: 0.05, s: 0.8 }, n = o.seats ?? 3, w = (W - 0.44) / n; k.use(C);
  k.rbox(0, 0.2, 0.06, W - 0.1, 0.24, 0.84, 0.04); for (const s of [-1, 1]) k.rbox(s * (W / 2 - 0.11), 0.36, 0.02, 0.23, 0.56, 0.92, 0.09, { puff: 0.05 });
  k.at([0, 0.56, 0.4], [0.16, 0, 0], () => k.rbox(0, 0.06, 0.04, W - 0.16, 0.66, 0.2, 0.08));
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.22 + w * (i + 0.5), q = sag * (i === 1 ? 1.4 : 0.8); k.use(C);
    k.at([x, 0.39, -0.05], [0.03 * q, 0.02 * (i - 1) * q, 0.03 * (i - 1) * q], () => { k.rbox(0, 0, 0, w - 0.015, 0.15, 0.66, 0.05, { puff: 0.09, seg: 3 }); });
    k.at([x, 0.7, 0.24], [0.2 + 0.05 * q, 0.03 * (i - 1) * q, 0.05 * (i - 1) * q], () => k.rbox(0, 0, 0, w - 0.02, 0.5, 0.17, 0.07, { puff: 0.14, seg: 3 }));
  }
  k.use({ l: 'wood', c: [0.1, 0.055, 0.03], r: 0.5 });
  for (const x of [-1, 1]) for (const z of [-0.33, 0.43]) k.cyl([x * (W / 2 - 0.13), 0, z], [x * (W / 2 - 0.13), 0.09, z], 0.02, 0.028, { seg: 9 });
  if (o.quilt) {
    k.use(PIC(0.95));
    k.drape(SIGN.quilt, 20, 22, (u, v) => {
      const t = v * 1.5, wave = 0.012 * Math.sin(u * 17 + v * 4), x = -0.44 + u * 0.82 + 0.02 * Math.sin(v * 9);
      return t < 0.62 ? [x, 0.5 + t * 0.78 + wave, 0.17 + t * 0.12 - 0.012 * Math.cos(u * 21)] :
        t < 0.82 ? [x, 0.985 + 0.02 * Math.sin((t - 0.62) * 15) + wave, 0.245 + (t - 0.62) * 1.55] : [x, 0.985 - (t - 0.82) * 0.95, 0.56 + 0.02 * Math.sin(u * 12)];
    }, { two: 0.012, flip: true });
  }
}
export function pillow(k, o = {}) {
  k.use({ l: 'fabric', c: [1, 1, 1], tint: 1, r: 0.95, in: 1 }); k.rbox(0, 0.2, 0, 0.42, 0.42, 0.13, 0.06, { puff: 0.3, seg: 3 });
  if (o.button) { k.use(paint([0.05, 0.04, 0.03], 0.4)); k.ball(0, 0.2, -0.105, 0.012, { seg: 8, rings: 5 }); }
}
export function coffeeTable(k, o = {}) {
  const L = 1.15; k.use({ l: 'wood', c: o.c || [0.2, 0.11, 0.05], r: 0.4, in: 1 });
  for (let i = 0; i < 4; i++) k.box(0, 0.42, -0.24 + i * 0.16, L, 0.035, 0.155, { bevel: 0.006 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (L / 2 - 0.07), 0.2, z * 0.25, 0.055, 0.4, 0.055, { grain: 'y', bevel: 0.006 });
  k.box(0, 0.13, 0, L - 0.16, 0.02, 0.46, { bevel: 0.004 });
  if (o.mess) {
    for (const [x, z, a, c] of [[-0.42, 0.1, 0.3, [0.4, 0.03, 0.025]], [-0.33, -0.12, 1.2, [0.4, 0.03, 0.025]], [0.36, 0.16, 2, [0.03, 0.12, 0.3]]])
      k.at([x, 0.438, z], a, () => {
      k.use(ALU, { r: 0.3 }); k.lathe([[0, 0.004], [0.025, 0], [0.032, 0.012]], { seg: 12 });
      k.lathe([[0.032, 0.108], [0.026, 0.12], [0.024, 0.116], [0, 0.116]], { seg: 12 }); k.use(paint(c, 0.35, { m: 0.4 }));
      k.lathe([[0.0325, 0.011], [0.0325, 0.109]], { seg: 14 });
    });
    k.use(paint([0.02, 0.02, 0.022], 0.5)); k.box(0.1, 0.45, 0.12, 0.05, 0.02, 0.17, { rot: [0, 0.5, 0], bevel: 0.006 }); k.use(paint([0.24, 0.07, 0.03], 0.3));
    k.lathe([[0.05, 0], [0.11, 0.02], [0.15, 0.075], [0.155, 0.08], [0.14, 0.075], [0.1, 0.03], [0, 0.02]], { at: [-0.05, 0.438, -0.08], seg: 22 });
    k.use({ l: 'rock', c: [0.6, 0.4, 0.13], r: 0.9 });
    for (let i = 0; i < 26; i++) {
      const a = k.r.range(0, TAU), d = Math.sqrt(k.r.next()) * 0.11;
      k.rock(-0.05 + Math.cos(a) * d, 0.5 + 0.03 * (1 - d / 0.11) + k.r.range(0, 0.012), -0.08 + Math.sin(a) * d, 0.02, i, 0.3);
    }
  }
  if (o.book) {
    k.use(PIC(0.4)); k.at([0.22, 0.445, 0], [-Math.PI / 2, 0, 0.12], () => k.picture(SIGN.topo, 0.3, 0.3)); k.use(paint([0.5, 0.48, 0.44], 0.3));
    k.lathe([[0, 0], [0.05, 0], [0.065, 0.1], [0.03, 0.2], [0.035, 0.24], [0.028, 0.24], [0.02, 0.2], [0, 0.2]], { at: [-0.3, 0.438, 0], seg: 20 });
  }
}

/** A big television on a low cabinet, screen toward -Z. The picture is lit by the instance's power. */
export function telly(k, o = {}) {
  const w = o.old ? 0.62 : 1.42, h = o.old ? 0.48 : 0.82, y = o.old ? 0.98 : 1.08;
  if (!o.old) {
    k.use({ l: 'wood', c: o.c || [0.13, 0.075, 0.035], r: 0.5, in: 1 }); k.box(0, 0.28, 0.02, 1.7, 0.5, 0.42, { bevel: 0.008 });
    k.box(0, 0.545, 0.02, 1.76, 0.03, 0.46, { bevel: 0.006 });
    for (const x of [-0.43, 0.43]) {
      k.box(x, 0.29, -0.2, 0.8, 0.4, 0.016, { bevel: 0.005 }); k.use(BRASS); k.ball(x * 0.2, 0.3, -0.225, 0.014, { seg: 8, rings: 5 });
      k.use({ l: 'wood', c: o.c || [0.13, 0.075, 0.035], r: 0.5, in: 1 });
    }
    k.use(DARK); k.box(0, 0.575, 0.03, 0.5, 0.02, 0.24, { bevel: 0.006 }); k.box(0, 0.62, 0.05, 0.08, 0.1, 0.04, {}); k.use(paint([0.012, 0.012, 0.013], 0.25));
    k.box(0, y, 0.02, w + 0.03, h + 0.03, 0.035, { bevel: 0.008 });
  }
  else {
    k.use({ l: 'wood', c: [0.16, 0.08, 0.035], r: 0.4 }); k.rbox(0, y, 0.2, w + 0.16, h + 0.12, 0.44, 0.03); k.use(DARK);
    k.rbox(0, y, -0.02, w + 0.04, h + 0.04, 0.03, 0.03); for (const s of [-1, 1]) k.tube([[0, y + 0.29, 0.2], [s * 0.3, y + 0.75, 0.24]], 0.004, { seg: 5 });
  }
  k.use(paint([1, 1, 1], 0.12, { e: 0.09 })); k.at([0, y, o.old ? -0.045 : -0.0], [0, Math.PI, 0], () => k.picture(SIGN.tv, w, h));
}

export function floorLamp(k) {
  k.use(BRASS, { r: 0.4 }); k.lathe([[0, 0], [0.15, 0], [0.155, 0.012], [0.05, 0.03], [0.014, 0.05]], { seg: 24 });
  k.cyl([0, 0.04, 0], [0, 1.46, 0], 0.012, 0.011, { seg: 10 }); k.use({ l: 'canvas', c: [1, 0.72, 0.42], r: 0.95, e: 0.05, tr: 0.9, j: 0 });
  const P = [[0.225, 1.27], [0.2, 1.36], [0.165, 1.47], [0.135, 1.58]]; k.lathe(P, { seg: 36 });
  k.lathe(P.slice().reverse().map(([a, b]) => [a - 0.004, b]), { seg: 36 }); k.use(paint([1, 0.8, 0.5], 0.5, { e: 0.6 }));
  k.ball(0, 1.4, 0, 0.042, { seg: 12, rings: 8 }); k.use(paint([0.35, 0.22, 0.12], 0.8));
  for (const [a, b] of [[0.226, 1.272], [0.136, 1.578]]) k.lathe([[a, b - 0.006], [a + 0.003, b], [a, b + 0.006]], { seg: 36 });
}
/** Ceiling lamp: hangs from its origin. */
export function pendant(k) {
  k.use(DARK); k.cyl([0, 0, 0], [0, -0.35, 0], 0.004, 0.004, { seg: 5 }); k.use(paint([0.1, 0.2, 0.13], 0.35));
  const P = [[0.03, -0.35], [0.08, -0.37], [0.19, -0.47], [0.2, -0.49]]; k.lathe(P.slice().reverse(), { seg: 28 }); k.use(paint([0.8, 0.78, 0.7], 0.6));
  k.lathe(P.map(([a, b]) => [a - 0.006, b - 0.004]), { seg: 28 }); k.use(paint([1, 0.75, 0.42], 0.5, { e: 0.8 })); k.ball(0, -0.46, 0, 0.04, { seg: 12, rings: 8 });
}

const CUP = [[0, 0.05], [0.008, 0.05], [0.007, 0.085], [0.03, 0.115], [0.042, 0.16], [0.047, 0.2], [0.043, 0.2], [0.026, 0.12], [0, 0.112]];
/** Second place, mostly. */
export function bowlingTrophy(k, o = {}) {
  k.use(paint([0.32, 0.3, 0.27], 0.2)); k.box(0, 0.022, 0, 0.095, 0.045, 0.075, { bevel: 0.004 }); k.use(BRASS);
  if (o.cup) {
    k.lathe(CUP, { seg: 20 }); k.mirror(() => k.tube(curve([[0.04, 0.185, 0], [0.075, 0.18, 0], [0.07, 0.145, 0], [0.034, 0.13, 0]], 4), 0.004, { seg: 6 }));
  } else {
    k.cyl([0, 0.045, 0], [0, 0.1, 0], 0.012, 0.009, { seg: 10 }); k.tube([[0.012, 0.1, 0.01], [0.004, 0.155, 0.0]], 0.0085, { seg: 7 });
    k.tube([[-0.02, 0.1, 0.03], [-0.004, 0.13, 0.012], [0, 0.155, 0]], 0.0085, { seg: 7 });
    k.tube([[0, 0.15, 0], [0.004, 0.2, -0.014]], (t) => 0.014 + 0.004 * t, { seg: 9, cap: 'round' }); k.ball(0.006, 0.228, -0.02, 0.0145, { seg: 12, rings: 8 });
    k.tube([[0.018, 0.196, -0.012], [0.034, 0.165, -0.03], [0.03, 0.135, -0.055]], 0.006, { seg: 6 });
    k.tube([[-0.01, 0.196, -0.012], [-0.045, 0.19, 0.006]], 0.006, { seg: 6 }); k.ball(0.03, 0.125, -0.062, 0.02, { seg: 14, rings: 9 });
  }
  k.use(paint([0.7, 0.55, 0.25], 0.3, { m: 1 })); k.box(0, 0.022, -0.039, 0.06, 0.02, 0.002, {});
}
export function bookshelf(k, o = {}) {
  const W = 1.0, H = 1.95, D = 0.3; k.use({ l: 'wood', c: o.c || [0.17, 0.095, 0.045], r: 0.5, in: 1 });
  for (const s of [-1, 1]) k.box(s * W / 2, H / 2, 0, 0.03, H, D, { grain: 'y', bevel: 0.004 });
  for (let i = 0; i < 6; i++) k.box(0, 0.06 + i * 0.37, 0, W, 0.025, D - 0.01, { bevel: 0.004 }); k.box(0, H / 2, D / 2 - 0.008, W, H, 0.012, { grain: 'y' });
  if (o.books !== false) for (const i of o.rows || [0, 1, 3]) {
    const w = i === 3 ? 0.55 : 0.94, x = i === 3 ? -0.18 : 0; k.use(PIC(0.7));
    k.at([x, 0.075 + i * 0.37 + 0.13, -0.1], [0, Math.PI, 0], () => k.picture(SIGN.books, w, 0.26)); k.use(paint([0.5, 0.46, 0.36], 0.95));
    k.box(x, 0.075 + i * 0.37 + 0.125, -0.0, w, 0.24, 0.19, {});
  }
}
/** A frame on the wall, facing +Z. o.pic: name of a picture, or none for a photograph to be put in. */
export function frame(k, o) {
  const { w, h } = o, t = o.t ?? 0.03; k.use({ l: 'wood', c: o.c || [0.14, 0.075, 0.035], r: 0.4, in: 1 });
  for (const s of [-1, 1]) {
    k.box(s * (w / 2 + t / 2), 0, 0.012, t, h + t * 2, 0.026, { grain: 'y', bevel: 0.005 }); k.box(0, s * (h / 2 + t / 2), 0.012, w, t, 0.026, { bevel: 0.005 });
  }
  k.use(paint([0.7, 0.68, 0.6], 0.9)); k.box(0, 0, 0.004, w, h, 0.006, {});
  if (o.pic) { k.use(PIC(0.3)); k.at([0, 0, 0.009], 0, () => k.picture(SIGN[o.pic], w - (o.mat ?? 0.03) * 2, h - (o.mat ?? 0.03) * 2)); }
}
export function fishPlaque(k) {
  k.use({ l: 'wood', c: [0.13, 0.062, 0.026], r: 0.35, in: 1 });
  k.extrude([...Array(28)].map((_, i) => { const a = (i / 28) * TAU; return [Math.cos(a) * 0.37, Math.sin(a) * 0.165]; }), 0.025, { bevel: 0.008 });
  const from = k.nv, n = 20, fin = (pts) => { k.poly(pts, [[...pts.keys()]], {}); }; k.use({ l: 'paint', c: [0.3, 0.32, 0.2], r: 0.22, j: 0 });
  k.tube([...Array(n)].map((_, i) => {
    const t = i / (n - 1); return [-0.28 + t * 0.53, 0.012 + 0.03 * Math.sin(t * 3), 0.07];
  }), (t) => 0.004 + 0.06 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.75) + 0.012 * t, { seg: 16, squash: [1, 0.62], cap: 'round' });
  fin([[0.24, -0.015, 0.071], [0.335, -0.075, 0.068], [0.31, 0.012, 0.071], [0.335, 0.1, 0.068], [0.24, 0.04, 0.071]]);
  fin([[-0.07, 0.092, 0.07], [0.07, 0.08, 0.07], [0.075, 0.12, 0.068], [-0.03, 0.145, 0.068]]); fin([[0.1, -0.03, 0.07], [0.17, -0.02, 0.07], [0.15, -0.075, 0.068]]);
  fin([[-0.1, -0.03, 0.11], [-0.03, -0.075, 0.105], [-0.05, -0.02, 0.112]]);
  k.paint(from, (x, y, z, nx, ny, nz, o) => {
    const b = Math.max(0, Math.min(1, (0.03 - y) / 0.07)), spot = noise2(x * 90, y * 90) > 0.28 && y > -0.01 ? 0.45 : 1; o.c[0] = lerp(0.2, 0.62, b) * spot;
    o.c[1] = lerp(0.25, 0.52, b) * spot; o.c[2] = lerp(0.13, 0.4, b) * spot;
  });
  k.use(paint([0.75, 0.6, 0.12], 0.1)); k.ball(-0.232, 0.03, 0.1, 0.011, { seg: 10, rings: 7 }); k.use(paint([0.01, 0.01, 0.01], 0.05));
  k.ball(-0.232, 0.03, 0.108, 0.006, { seg: 8, rings: 6 }); k.use(BRASS); k.box(0, -0.128, 0.028, 0.13, 0.026, 0.003, {});
}
/** o.c: a plain one in that colour, otherwise the one everybody's aunt has. */
export function rug(k, o = {}) {
  const w = o.w ?? 2.5, d = o.d ?? 1.7; k.use({ l: 'fabric', c: o.c || [0.16, 0.05, 0.03], r: 1, s: 0.5 });
  k.box(0, o.c ? 0.01 : 0.006, 0, w + 0.02, o.c ? 0.02 : 0.01, d + 0.02, { bevel: o.c ? 0.006 : 0 });
  if (o.c) {
    k.use({ l: 'fabric', c: o.c.map((q) => q * 0.7), r: 1 });
    for (const s of [-1, 1]) { k.box(s * (w / 2 - 0.08), 0.0215, 0, 0.03, 0.002, d - 0.13, {}); k.box(0, 0.0215, s * (d / 2 - 0.08), w - 0.13, 0.002, 0.03, {}); } return;
  }
  k.use({ ...PIC(0.98), c: [0.74, 0.7, 0.66] }); k.at([0, 0.012, 0], [-Math.PI / 2, 0, 0], () => k.picture(SIGN.rug, w, d));
}
/** For content. */
export function ringLight(k) {
  k.use(DARK); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.tube([[0, 0.55, 0], [Math.cos(a) * 0.34, 0.01, Math.sin(a) * 0.34]], 0.01, { seg: 6 }); }
  k.cyl([0, 0.3, 0], [0, 1.5, 0], 0.013, 0.011, { seg: 9 });
  const ring = (R, r, z) => k.tube([...Array(33)].map((_, i) => {
    const a = (i / 32) * TAU; return [Math.cos(a) * R, 1.72 + Math.sin(a) * R, z];
  }), r, { seg: 8, cap: '' });
  ring(0.22, 0.03, 0.02); k.use(paint([1, 0.95, 0.88], 0.5, { e: 0.42 })); ring(0.22, 0.026, -0.008); k.use(paint([0.02, 0.02, 0.022], 0.1));
  k.rbox(0, 1.72, 0, 0.075, 0.15, 0.01, 0.01);
}
export function stool(k, o = {}) {
  k.use({ l: 'wood', c: o.c || [0.25, 0.14, 0.065], r: 0.6, in: 1 }); for (const z of [-0.075, 0.075]) k.box(0, 0.325, z, 0.44, 0.032, 0.142, { bevel: 0.006 });
  k.box(0, 0.16, 0, 0.36, 0.09, 0.022, { bevel: 0.004 });
  k.mirror(() => { for (const z of [-1, 1]) k.beam([0.17, 0.31, z * 0.1], [0.205, 0, z * 0.145], 0.042, 0.042); k.box(0.19, 0.16, 0, 0.022, 0.05, 0.24, {}); });
}
/** The sort that is rubbed on a jumper first: a fat caterpillar in three colours. Origin where the fluff begins, handle downwards. */
export function duster(k) {
  k.use({ ...PINE, c: [0.4, 0.24, 0.1], r: 0.4 }); k.cyl([0, -0.42, 0], [0, 0.0, 0], 0.011, 0.013, { seg: 9 }); k.use(paint([0.35, 0.03, 0.025], 0.5));
  k.lathe([[0.013, -0.07], [0.02, -0.06], [0.021, -0.02], [0.012, 0.0]], { seg: 12 });
  const r = k.r, q = k.cut, HUE = [[0.75, 0.4, 0.02], [0.62, 0.05, 0.16], [0.03, 0.26, 0.42]]; for (let i = 0; i < 420; i++) {
    const from = q.nv, t = i / 420, y = -0.03 + 0.27 * t, a = i * 2.4 + r.range(-0.3, 0.3), l = 0.085 * Math.sqrt(1.03 - (2 * t - 1) ** 2 * 0.82) * r.range(0.8, 1.15), w = r.range(0.016, 0.024), end = Math.max(0, t - 0.7) / 0.3, up = r.range(-0.35, 0.35) + 1.2 * end,
      n = Math.hypot(1, up), out = 1 / n, rise = up / n, curl = r.range(-0.4, 0.4), k3 = Math.min(1.999, Math.max(0, t * 3 - 0.5 + r.range(-0.12, 0.12))), h = k3 | 0, c = r.range(0.6, 1.1);
    q.use({ l: 'cut', c: [0, 1, 2].map((e) => (HUE[h][e] + (HUE[h + 1][e] - HUE[h][e]) * smooth(0.3, 0.7, k3 - h)) * c), r: 1 });
    q.drape(SIGN.feather, 1, 4, (u, v) => {
      const d = 0.008 + out * l * v, x = (2 * u - 1) * w + curl * l * v * v;
      return [Math.cos(a) * d - Math.sin(a) * x, y + rise * l * v - 0.3 * l * v * v, Math.sin(a) * d + Math.cos(a) * x];
    });
    for (let j = from; j < q.nv; j++) {
      const f = 1 - 0.8 * end, m = [Math.cos(a) * f, 0.35 + end, Math.sin(a) * f], z = Math.hypot(...m);
      m.forEach((v, e) => { q.N[j * 4 + e] = (v / z) * 32767; });
    } // lit as one soft body and not as so many cards
  }
}
/** The tree that the house is in. */
export function trunk(k) {
  k.use({ l: 'bark', c: [0.17, 0.125, 0.09], r: 0.96 });
  k.tube([[0.04, -0.1, 0], [0, 1.3, 0.02], [-0.03, 2.8, 0]], (t) => 0.36 - 0.05 * t + 0.05 * Math.max(0, 0.2 - t), { seg: 24, cap: '' });
  k.tube([[0.25, 2.0, 0], [0.8, 2.45, 0.1], [1.3, 2.8, 0.15]], (t) => 0.12 - 0.04 * t, { seg: 12, cap: '' }); k.use({ ...PINE, c: [0.4, 0.27, 0.14] });
  k.box(0, 1.5, -0.38, 0.5, 0.03, 0.14, {});
}
export const pyramid = (k) => {
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j; i++) k.at([(i - (3 - j) / 2) * 0.068, j * 0.122, 0], i * 2 + j, () => {
    k.use(ALU, { r: 0.3 }); k.lathe([[0, 0.004], [0.025, 0], [0.032, 0.012]], { seg: 10 });
    k.lathe([[0.032, 0.108], [0.026, 0.12], [0.024, 0.116], [0, 0.116]], { seg: 10 }); k.use(paint([0.4, 0.03, 0.025], 0.35, { m: 0.4 }));
    k.lathe([[0.0325, 0.011], [0.0325, 0.109]], { seg: 12 });
  });
};
/** A stag party hat for whoever is on the wall. Origin at the brim. */
export function partyHat(k) {
  k.bands(6, 'v', 24, 1, (u, v) => {
    const a = (u + v * 0.35) * TAU, r = 0.085 * (1 - v) + 0.003; return [Math.cos(a) * r, v * 0.21, Math.sin(a) * r];
  }, [paint([0.6, 0.04, 0.05], 0.45), paint([0.75, 0.6, 0.12], 0.4)], { two: 0.002, flip: true });
  k.use({ l: 'fabric', c: [0.8, 0.78, 0.7], r: 1 }); k.ball(0, 0.215, 0, 0.022, { seg: 10, rings: 7 });
}
