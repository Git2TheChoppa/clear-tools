// The last few odds and ends: posts, the tire swing, a snow shovel, a pumpkin nobody has carved yet, tables put away for the year.
import { DARK, IRON, PINE, GREY, ROPE, picnicTable } from './camp.js';
import { tire } from './gear.js';

const LOG = { l: 'log', c: [0.3, 0.22, 0.14], r: 0.92 };
export function post(k, o = {}) {
  const H = o.H ?? 3; k.use(LOG); k.cyl([0, -0.3, 0], [0.03, H, 0.01], 0.055, 0.045, { cap: 'end', seg: k.n(9, 5) }); return { box: [0.07, H / 2, 0.07], mass: 16 };
}
/** Two log A-frames and a beam at 3.2 m. */
export function swingFrame(k) {
  k.use(LOG); const s = k.n(10, 6);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) k.cyl([x * 2.05, -0.2, z * 1.0], [x * 1.68, 3.3, z * -0.08], 0.075, 0.06, { cap: 'end', seg: s });
    k.cyl([x * 1.95, 0.95, -0.78], [x * 1.95, 0.95, 0.78], 0.05, 0.045, { cap: 'end', seg: s });
  }
  k.cyl([-2.15, 3.2, 0], [2.15, 3.2, 0], 0.085, 0.07, { cap: 'end', seg: k.n(12, 6) });
  if (k.hi) {
    k.use(ROPE);
    for (const x of [-1.68, 1.68]) for (let i = 0; i < 4; i++) k.tube([...Array(9)].map((_, j) => {
      const a = (j / 8) * Math.PI * 2; return [x + 0.03 * i - 0.045, 3.2 + Math.cos(a) * 0.1, Math.sin(a) * 0.13];
    }), 0.011, { seg: 4, cap: '' });
  }
  return { mass: 120 };
}
/** Rope and tire, hanging from the origin. o.bare: somebody has the tire. */
export function swing(k, o = {}) {
  k.use(ROPE, { c: [0.5, 0.42, 0.28] }); const end = o.bare ? -1.55 : -1.86; k.tube([[0, 0.1, 0], [0.01, -0.6, 0], [0, end, 0]], 0.0145, { seg: k.n(7, 4) });
  for (const y of [0.0, end + 0.16]) k.tube([[0, y + 0.045, 0], [0.012, y, 0.01], [0, y - 0.045, 0]], (t) => 0.018 + 0.016 * Math.sin(Math.PI * t), { seg: k.n(7, 4) });
  if (o.bare) k.tube([[0, end, 0], [0.05, end - 0.1, 0.02], [0.02, end - 0.24, 0.03]], 0.02, { seg: 6 }); else {
    k.at([0, -2.55, 0], 0, () => tire(k)); k.use(ROPE, { c: [0.5, 0.42, 0.28] });
    k.tube([[-0.02, -1.84, 0.13], [0, -1.8, 0.02], [0.02, -1.84, -0.13]], 0.016, { seg: 5 });
  }
  return { mass: 13 };
}
export function shovel(k) {
  k.use({ ...PINE, c: [0.46, 0.33, 0.18], r: 0.6 }); k.cyl([0, 0.32, 0], [0, 1.34, 0], 0.016, 0.016, { seg: k.n(8, 5) });
  k.use({ l: 'paint', c: [0.42, 0.03, 0.02], r: 0.45, g: 0.25 });
  k.grid(k.n(8, 3), k.n(5, 2), (u, v) => [(u - 0.5) * 0.48, v * 0.4, -0.05 + 0.09 * (Math.abs(u - 0.5) * 2) ** 2 + 0.05 * (1 - v)], { two: 0.008 }); k.use(DARK);
  k.box(0, 1.36, 0, 0.13, 0.03, 0.03, { bevel: 0.008 }); return { mass: 2 };
}
export function pumpkin(k) {
  k.use({ l: 'paint', c: [0.62, 0.16, 0.012], r: 0.5, g: 0.12, j: 0 }); const n = k.n(40, 14), m = k.n(12, 6);
  k.grid(n, m, (u, v) => {
    const a = u * Math.PI * 2, b = v * Math.PI, rib = 1 - 0.09 * Math.abs(Math.cos(a * 5)) ** 3, r = 0.19 * Math.sin(b) ** 0.8 * rib;
    return [Math.cos(a) * r, 0.15 - 0.145 * Math.cos(b) - 0.035 * (v > 0.8 ? ((v - 0.8) / 0.2) ** 2 : 0), Math.sin(a) * r];
  }, { flip: true });
  k.use({ l: 'end', c: [0.2, 0.2, 0.09] }); k.tube([[0, 0.24, 0], [0.005, 0.3, 0], [0.035, 0.345, 0.01]], (t) => 0.026 - 0.008 * t, { seg: 6 });
  return { box: [0.18, 0.15, 0.18], mass: 5 };
}
/** One picnic table upside down on another. The season is over. */
export function stackedTables(k) { picnicTable(k); k.at([0, 1.55, 0], [0, 0.04, Math.PI], () => picnicTable(k)); return { box: [0.84, 0.78, 0.93], mass: 90 }; }
export function bucket(k) {
  k.use(IRON, { l: 'galv', c: [0.5, 0.5, 0.5], m: 0.7, r: 0.5 });
  k.lathe([[0, 0.006], [0.105, 0], [0.145, 0.28], [0.152, 0.285], [0.14, 0.28], [0.1, 0.015], [0, 0.015]], { seg: k.n(18, 8) });
  k.tube([...Array(k.n(9, 5))].map((_, i, a) => {
    const t = (i / (a.length - 1)) * Math.PI; return [Math.cos(t) * 0.15, 0.27 + Math.sin(t) * 0.05, Math.sin(t) * 0.14];
  }), 0.004, { seg: 4 });
  return { box: [0.15, 0.15, 0.15], mass: 2 };
}
/** Whatever was not worth driving home, under a tarp with a rope round it. */
export function tarpPile(k) {
  k.use({ l: 'nylon', c: [0.05, 0.13, 0.26], r: 0.55, g: 0.2 }); const n = k.n(26, 10), m = k.n(16, 7);
  k.grid(n, m, (u, v) => {
    const x = (u - 0.5) * 2.6, z = (v - 0.5) * 1.7, e = Math.min(1, 3.2 * Math.min(0.5 - Math.abs(u - 0.5), 0.5 - Math.abs(v - 0.5))),
      lump = 0.74 + 0.16 * Math.sin(x * 2.3 + 1) + 0.1 * Math.cos(z * 3.1 + x), fold = 0.03 * Math.sin(x * 13 + z * 4) + 0.02 * Math.sin(z * 17 - x * 6);
    return [x * (0.82 + 0.18 * (1 - e)), Math.max(0.01, lump * Math.pow(e, 0.55) + fold * e), z * (0.82 + 0.18 * (1 - e))];
  }, { flip: true });
  k.use(ROPE);
  for (const x of [-0.45, 0.5]) k.tube([...Array(k.n(15, 7))].map((_, i, a) => {
    const v = i / (a.length - 1), z = (v - 0.5) * 1.62, e = Math.min(1, 3.2 * (0.5 - Math.abs(v - 0.5))),
      l = 0.74 + 0.16 * Math.sin(x * 2.3 + 1) + 0.1 * Math.cos(z * 3.1 + x);
    return [x, l * Math.pow(e, 0.55) + 0.03, z * (0.82 + 0.18 * (1 - e))];
  }), 0.009, { seg: 5 });
  k.use(GREY); for (const [x, z] of [[-1.2, 0.8], [1.22, -0.78], [1.15, 0.82]]) k.box(x, 0.05, z, 0.2, 0.09, 0.12, { bevel: 0.01 });
  return { box: [1.1, 0.42, 0.7], mass: 60 };
}
