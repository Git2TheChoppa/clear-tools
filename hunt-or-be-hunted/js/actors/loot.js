// The junk on your antlers. Every item is a real object at real size, built from a handful of tubes, sheets and lathes (see viewmodel/kit.js),
// and all of them share one material. Ids match content/loot.js.
import * as THREE from 'three';
import { RNG, noise2, clamp, lerp, smooth } from '../core/math.js';
import { unpackAll } from './meshpack.js';
import { Model, lootMaterial, PLAIN, CLOTH, DENIM, IRON, ATLAS, NET, ROPE, RUBBER, STRAW, FEATHER, MIRROR, VINYL, WEB, MESH, PAINT, SCREEN, BULB, LEATHER, WOOD, NEEDLE } from './viewmodel/kit.js';
import { RECT, inRect } from './viewmodel/atlas.js';
import kevinPack from './viewmodel/kevin.js';
import duckPack from './viewmodel/duck.js';

const { PI, sin, cos, abs, hypot, max, min, sqrt, sign } = Math, TAU = PI * 2;
/** sRGB hex -> linear albedo. */
const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const BLAZE = [0.92, 0.17, 0.008], STEEL = [0.56, 0.57, 0.58], RUST = [0.2, 0.17, 0.15], WHITE = [0.74, 0.73, 0.7], ROPE_TAN = [0.34, 0.24, 0.13];

/** Loops of cord thrown over the hook, then a line down to y. */
function hangingCord(m, y, r, ink, { turns = 2, wide = 0.02, tail = 0 } = {}) {
  m.ink(...ink); for (let i = 0; i < turns; i++) m.tube([0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * TAU; return [(i - (turns - 1) / 2) * r * 2.1 + sin(a) * 0.002, cos(a) * wide * 0.8 - wide * 0.55, sin(a) * wide]; }), { r, loop: true, seg: m.lod(6, 4), steps: m.lod(2, 1) });
  m.tube([[0, -wide * 1.3, 0], [0.003, y * 0.5, 0.002], [0, y, 0]], { r, seg: m.lod(6, 4) }); m.at({ p: [0, -wide * 1.35, 0.003] }, () => m.ball([r * 2, r * 2.1, r * 2], { seg: m.lod(8, 5) })); if (tail) m.tube([[0, -wide * 1.35, 0.004], [0.02, -wide * 1.4 - tail * 0.5, 0.012], [0.016, -wide * 1.4 - tail, 0.01]], { r, seg: m.lod(6, 4) });
}
const LINK = 0.72;
/** Interlocking oval links, going down from a point. Returns the y of the lower end. */
function chainLinks(m, from, n, size, bar, wander = 0.2) { for (let i = 0; i < n; i++) m.at({ p: [from[0], from[1] - i * size * LINK, from[2]], r: [0, (i % 2) * (PI / 2) + (i ? noise2(i * 3.7, 1) * wander : 0), noise2(i * 2.3, 5) * wander * 0.6] }, () => m.tube([[-size * 0.17, size * 0.4, 0], [size * 0.17, size * 0.4, 0], [size * 0.29, size * 0.2, 0], [size * 0.29, -size * 0.2, 0], [size * 0.17, -size * 0.4, 0], [-size * 0.17, -size * 0.4, 0], [-size * 0.29, -size * 0.2, 0], [-size * 0.29, size * 0.2, 0]], { r: bar, loop: true, seg: m.lod(6, 3), steps: m.lod(2, 1) })); return from[1] - (n - 1) * size * LINK - size * 0.42; }

/** One bulb of a light chain: screw cap and pointed glass, pointing along -Y from the origin. */
function bulb(m, colour, phase) { m.ink([0.012, 0.05, 0.02], 0.55).lathe([[0.0052, 0.002], [0.0062, -0.012]].reverse(), { seg: m.lod(7, 4) }); m.ink(colour, 0.12, 0, BULB, phase).lathe([[0.0005, -0.041], [0.0034, -0.036], [0.0078, -0.026], [0.0084, -0.019], [0.0058, -0.011]], { seg: m.lod(8, 5) }); }
const BULBS = [[0.85, 0.02, 0.012], [0.02, 0.62, 0.05], [0.03, 0.12, 0.95], [0.95, 0.42, 0.02], [0.85, 0.09, 0.5]];
/** A light chain along a path of points. Used for the bundle and, in first person, wound along the real antlers. aim(p) = unit vector the bulbs point at. */
export function lightChain(m, path, { every = 0.062, seed = 3, aim = () => [0, -1, 0], spots } = {}) {
  const r = new RNG(seed); for (const s of m.q ? [-1, 1] : [0]) m.ink([0.01, 0.045, 0.017], 0.5).tube(path.map((p, i) => [p[0] + s * 0.0016 * cos(i * 1.9), p[1] + s * 0.0016 * sin(i * 1.9), p[2]]), { r: m.lod(0.0017, 0.0024), seg: m.lod(5, 3), steps: m.lod(3, 1) });
  let run = every * 0.5, k = 0; for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1], l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); while (run < l) { const t = run / l, p = [0, 1, 2].map((q) => lerp(a[q], b[q], t)); const down = aim(p); spots?.push({ pos: p.map((q, j) => q + down[j] * 0.024), color: BULBS[k % 5], phase: ((k % 4) + 0.5) / 4 }); m.at({ p, aim: down, r: [r.range(-0.6, 0.6), r.range(0, 6), r.range(-0.6, 0.6)] }, () => bulb(m, BULBS[k % 5], ((k % 4) + 0.5) / 4)); k++; run += every * r.range(0.85, 1.15); } run -= l; } return m;
}

/** Each builder fills a Model and returns {swing, length, ...}. Hook at the origin, hanging towards -Y, best side towards +Z. */
const BUILD = {
  cap(m) {
    m.at({ r: [PI / 2 - 0.42, 0, 0.12] }, () => m.at({ p: [0, -0.006, 0.098] }, () => {
      const A = 0.086, B = 0.1, dome = (th, f) => { const h = 0.112 + 0.02 * max(0, cos(th)) ** 2, r = cos(f * PI * 0.5) ** 0.58; return [A * r * sin(th), h * sin(f * PI * 0.5) ** 0.92, B * r * cos(th)]; }, F = 1.12, gap = 0.52;
      const panel = (a, b, n, low) => m.sheet(n, m.lod(9, 4), (u, v) => { const th = lerp(a, b, u); return dome(th, lerp(low(th), 1, v)); }, { flip: true, uv: (u, v) => [lerp(a, b, u) * 0.09, v * 0.13], shade: (u, v) => 0.86 + 0.14 * smooth(0, 0.12, v) });
      m.ink(BLAZE, 0.85, 0, CLOTH); panel(-F, F, m.lod(16, 6), () => 0); m.ink(BLAZE.map((q) => q * 0.8), 0.8, 0, MESH); panel(F, TAU - F, m.lod(26, 10), (th) => { const d = abs(th - PI) / gap; return d < 1 ? 0.42 * sqrt(1 - d * d) : 0; });
      m.ink(BLAZE.map((q) => q * 0.55), 0.9, 0, CLOTH); m.at({ p: [0, 0.128, 0] }, () => m.ball([0.008, 0.0045, 0.008], { seg: m.lod(9, 5) })); if (m.q) for (const th of [-F, F, 0]) m.tube(Array.from({ length: 9 }, (_, i) => { const p = dome(th, i / 8.2); return [p[0] * 1.008, p[1] * 1.008, p[2] * 1.008]; }), { r: 0.0012, seg: 4, steps: 2, caps: false });
      const brim = (u, v, y) => { const th = lerp(-1.22, 1.22, u), L = 0.076 * max(0, cos(th * 1.18)) ** 0.62, x = A * sin(th) * (1 + 0.1 * v), side = (x / A) ** 2; return [x, y - 0.006 * v - side * 0.03 * v ** 0.8, B * cos(th) + L * v]; };
      m.ink(BLAZE, 0.85, 0, CLOTH).sheet(m.lod(18, 8), m.lod(8, 3), (u, v) => brim(u, v, 0.0025), { uv: (u, v) => [u * 0.2, v * 0.08], shade: (u, v) => 1 - 0.16 * smooth(0.75, 1, sin(v * 46)) }); m.ink([0.03, 0.05, 0.03], 0.9, 0, CLOTH).sheet(m.lod(18, 8), m.lod(4, 2), (u, v) => brim(u, v, -0.0015), { flip: true, uv: (u, v) => [u * 0.2, v * 0.08] });
      m.ink(BLAZE.map((q) => q * 0.8), 0.85, 0, CLOTH).tube(Array.from({ length: m.lod(15, 7) }, (_, i, n = m.lod(14, 6)) => brim(i / n, 1, 0.0005)), { r: 0.0026, seg: m.lod(6, 4), steps: 2 });
      m.ink([0.75, 0.72, 0.62], 0.8, 0, ATLAS).sheet(m.lod(10, 3), m.lod(4, 2), (u, v) => { const p = dome(lerp(-0.5, 0.5, u), lerp(0.2, 0.55, v)); return p.map((q) => q * 1.012); }, { flip: true, uv: (u, v) => inRect(RECT.patch, u, v) });
      m.ink([0.02, 0.02, 0.022], 0.45).sheet(m.lod(10, 4), 1, (u, v) => { const th = PI + lerp(-gap * 1.15, gap * 1.15, u); return [A * sin(th) * 1.01, 0.002 + v * 0.017, B * cos(th) * 1.01]; }, { flip: true });
    })); return { swing: 0.9, length: 0.1 };
  },

  lights(m) {
    const r = new RNG(8), path = []; for (let i = 0; i < 34; i++) { const a = i * 0.62, k = 0.075 + 0.02 * sin(i * 1.7); path.push([sin(a) * k * (1 + 0.1 * r.next()), -0.085 - cos(a) * k * 1.12, (i - 17) * 0.0022 + 0.012 * sin(i * 2.4)]); } path.push([0.05, -0.2, 0.02], [0.035, -0.27, 0.03], [0.05, -0.335, 0.02]);
    lightChain(m, path, { every: m.lod(0.085, 0.2) }); m.ink([0.012, 0.05, 0.02], 0.4).at({ p: [0.05, -0.345, 0.02], r: [0, 0, 0.3] }, () => { m.box(0.02, 0.026, 0.013, 0.003); m.ink(STEEL, 0.3, 1); for (const s of [-1, 1]) m.at({ p: [s * 0.0055, -0.02, 0] }, () => m.box(0.0015, 0.016, 0.006, 0.0005)); }); return { swing: 0.7, length: 0.12, light: { color: 0xffb070, intensity: 0.8 } };
  },

  chair(m) {
    // Hangs by the top of its back, so it leans until the seat points at the ground ahead.
    m.at({ r: [0.42, 0, 0.05] }, () => {
      const alu = [[0.6, 0.61, 0.62], 0.3, 1, PLAIN], seg = m.lod(8, 4), steps = m.lod(3, 1), U = (w, a, b, round) => [[-w, ...a], [-w, ...b.map((q, i) => lerp(a[i], q, 0.5))], [-w, ...b.map((q, i) => lerp(a[i], q, 0.9))], [-w + round, ...b], [0, ...b], [w - round, ...b], [w, ...b.map((q, i) => lerp(a[i], q, 0.9))], [w, ...b.map((q, i) => lerp(a[i], q, 0.5))], [w, ...a]];
      m.ink(...alu).tube(U(0.262, [-0.52, 0.03], [-0.004, 0], 0.045), { r: 0.0125, seg, steps }).tube(U(0.252, [-0.5, 0.0], [-0.475, 0.46], 0.045), { r: 0.0125, seg, steps }).tube(U(0.282, [-0.27, 0.4], [-0.9, -0.05], 0.04), { r: 0.0115, seg, steps }).tube(U(0.27, [-0.28, -0.03], [-0.88, 0.44], 0.04).map((p, i) => (i > 5 ? [p[0], p[1] + 0.02 * (i - 5), p[2] + 0.018 * (i - 5)] : p)), { r: 0.0115, seg, steps });
      m.ink([0.72, 0.7, 0.62], 0.45); for (const s of [-1, 1]) m.at({ p: [s * 0.278, -0.262, 0.19], r: [0.03, 0, 0] }, () => m.box(0.046, 0.017, 0.46, 0.007)); m.ink([0.1, 0.1, 0.1], 0.5, 0.8); if (m.q) for (const s of [-1, 1]) for (const [y, z] of [[-0.5, 0.02], [-0.27, 0.38], [-0.28, -0.02], [-0.58, 0.18]]) m.at({ p: [s * 0.27, y, z] }, () => m.ball([0.018, 0.007, 0.007], { seg: 6 }));
      const tone = (i, n) => (i === 0 || i === n - 1 || i % 2 === 1 ? [0.012, 0.19, 0.085] : [0.72, 0.72, 0.68]), n = m.lod(12, 4);
      const web = (count, across, len, at, broken = -1) => { for (let i = 0; i < count; i++) { const c = ((i + 0.5) / count - 0.5) * across; m.ink(tone(i, count), 0.42, 0, WEB).sheet(1, i === broken ? n : n, (u, v) => { const w = (u - 0.5) * (across / count) * 0.8, t = i === broken ? v * 0.62 : v, sag = i === broken ? -0.55 * max(0, t - 0.18) ** 1.4 : -0.014 * sin(PI * t), over = 0.0028 * cos(t * (len.n + 0.0) * PI + (i % 2) * PI); return at(c + w, t, sag + over); }, { uv: (u, v) => [u * 0.05, v * 0.5] }); } };
      web(5, 0.47, { n: 6 }, (x, t, k) => [x, -0.012 - t * 0.49, 0.002 + t * 0.028 + k]); web(6, 0.44, { n: 5 }, (y, t, k) => [(t - 0.5) * 0.51, -0.25 + y, 0.015 - k * 0.7]); web(5, 0.45, { n: 6 }, (x, t, k) => [x, -0.497 + t * 0.022 + k, t * 0.45], 3); web(6, 0.4, { n: 5 }, (z, t, k) => [(t - 0.5) * 0.49, -0.487 - k * 0.7, 0.23 + z]);
    }); return { swing: 0.55, length: 0.42 };
  },

  pan(m) {
    m.at({ p: [0, -0.246, 0], r: [PI / 2, PI, 0] }, () => {
      const iron = [[0.03, 0.03, 0.032], 0.46, 0.35, IRON, 0.12], pour = (a, r, y) => { const d = min(abs(a), abs(a - PI), abs(a - TAU)), k = Math.exp(-((d / 0.13) ** 2)) * smooth(0.024, 0.045, y); return [r + 0.006 * k, y - 0.0035 * k]; };
      m.ink(...iron).lathe([[0.001, 0.002], [0.088, 0.002], [0.09, 0], [0.097, 0], [0.1, 0.002], [0.107, 0.006], [0.126, 0.044], [0.1295, 0.0465], [0.1295, 0.0505], [0.1245, 0.0505], [0.1195, 0.045], [0.103, 0.012], [0.098, 0.0075], [0.001, 0.007]], { seg: m.lod(40, 14), warp: pour, uvR: 0.12, shade: ([r, y]) => (y > 0.006 && r < 0.11 ? 0.8 : 1) });
      m.tube([[0, 0.036, 0.122], [0, 0.0405, 0.15], [0, 0.0425, 0.19], [0, 0.043, 0.232]], { r: 0.0095, oval: [1.55, 0.62], seg: m.lod(10, 5) }); m.at({ p: [0, 0.043, 0.246] }, () => m.tube([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [sin((k / 8) * TAU) * 0.0155, 0, cos((k / 8) * TAU) * 0.0185]), { r: 0.0074, loop: true, seg: m.lod(8, 4), steps: m.lod(2, 1) })); m.tube([[-0.034, 0.042, -0.121], [-0.02, 0.042, -0.142], [0.02, 0.042, -0.142], [0.034, 0.042, -0.121]], { r: 0.0062, seg: m.lod(7, 4) });
      // breakfast is still in it
      m.at({ p: [-0.022, 0.0074, -0.018] }, () => { m.ink([0.8, 0.77, 0.7], 0.32, 0, VINYL).sheet(m.lod(26, 9), m.lod(5, 2), (u, v) => { const a = u * TAU, R = 0.044 + 0.011 * noise2(cos(a) * 1.7 + 4, sin(a) * 1.7), q = 1 - v; return [cos(a) * R * q, 0.0042 * (1 - q ** 5) + 0.002 * noise2(cos(a) * q * 3, sin(a) * q * 3) * v, sin(a) * R * q]; }, { loopU: true, flip: true, tint: (u, v) => (v < 0.12 ? [0.42, 0.24, 0.09] : [0.8, 0.77, 0.7]) }); m.ink([0.88, 0.32, 0.012], 0.16, 0, VINYL).at({ p: [0.006, 0.0025, 0.004] }, () => m.ball([0.0165, 0.0105, 0.0165], { seg: m.lod(14, 7) })); });
    }); return { swing: 0.85, length: 0.24 };
  },

  net(m) {
    const a = m.joint([0, -0.2, 0]), r = new RNG(4), drape = (dz, w, len, s) => m.sheet(m.lod(30, 9), m.lod(14, 5), (u, v) => { const x = u * 2 - 1, open = smooth(0, 0.35, v), edge = 1 + 0.12 * noise2(x * 3 + s, 7); return [x * (0.035 + w * open) + 0.012 * noise2(v * 4, s), 0.012 - (abs(x) < 0.4 ? 0 : 0.03 * (abs(x) - 0.4)) - v * len * edge, dz + (0.014 + 0.034 * v) * sin(x * 7.5 + s + v * 1.6) + 0.01 * noise2(x * 4, v * 5 + s)]; }, { uv: (u, v) => [u * 0.62 + s, v * len * 1.25] });
    m.ink([0.1, 0.1, 0.05], 0.92, 0, NET).on(0, () => { drape(0.012, 0.19, 0.5, 1.3); if (m.q) drape(-0.016, 0.16, 0.56, 4.1); }, a, (x, y) => smooth(-0.12, -0.34, y));
    m.on(a, () => { for (let i = 0; i < m.lod(16, 5); i++) { const x = r.range(-0.17, 0.17), y = -r.range(0.3, 0.5), l = r.range(0.05, 0.13), t = r.range(0, 6); m.ink(r.pick([[0.08, 0.1, 0.035], [0.17, 0.125, 0.07], [0.04, 0.045, 0.025]]), 0.95, 0, CLOTH).sheet(1, m.lod(4, 2), (u, v) => [x + (u - 0.5) * 0.02 * cos(t + v * 2) + 0.01 * sin(v * 3 + t), y - v * l, 0.02 + (u - 0.5) * 0.02 * sin(t + v * 2) + v * 0.012]); } }); return { swing: 0.6, length: 0.25, joints: [{ bone: a, k: 6, soft: 0.35 }] };
  },

  cowbell(m) {
    const strap = m.lod(18, 9), ring = (u, v, k) => { const a = u * TAU; return [(v - 0.5) * 0.024, -0.026 - cos(a) * 0.036 * k, sin(a) * 0.024 * k]; }; m.ink([0.13, 0.058, 0.024], 0.6, 0, LEATHER).sheet(strap, 1, (u, v) => ring(u, v, 1.07), { loopU: true, uv: (u, v) => [v * 0.024, u * 0.2] }).sheet(strap, 1, (u, v) => ring(u, v, 0.98), { loopU: true, flip: true, uv: (u, v) => [v * 0.024, u * 0.2], shade: () => 0.6 });
    m.ink([0.5, 0.42, 0.25], 0.35, 1).at({ p: [0, -0.024, 0.0265], r: [0.1, 0, 0] }, () => m.tube([[-0.016, 0.011, 0], [0.016, 0.011, 0], [0.016, -0.011, 0], [-0.016, -0.011, 0]], { r: 0.0021, loop: true, sharp: true, seg: m.lod(6, 4) }).tube([[0.014, 0, 0.002], [-0.014, 0, 0.003]], { r: 0.0016, seg: 4 }));
    const brass = [[0.47, 0.28, 0.1], 0.36, 0.95, IRON, 0.2], sect = (v) => ({ w: lerp(0.031, 0.054, v ** 0.85), d: lerp(0.013, 0.036, v ** 0.9), y: lerp(-0.068, -0.196, v) }), at = (u, v, k = 1) => { const a = u * TAU, q = sect(v), c = cos(a), s = sin(a), e = 0.42; return [sign(c) * abs(c) ** e * q.w * k, q.y, sign(s) * abs(s) ** e * q.d * k]; };
    m.ink(...brass).tube([[-0.021, -0.07, 0], [-0.02, -0.052, 0], [0, -0.0455, 0], [0.02, -0.052, 0], [0.021, -0.07, 0]], { r: 0.0036, seg: m.lod(7, 4) }).sheet(m.lod(32, 12), m.lod(6, 2), at, { loopU: true, flip: true, uv: (u, v) => [u * 0.26, v * 0.13] }); m.sheet(m.lod(32, 12), 1, (u, v) => { const p = at(u, 0); return [p[0] * v, p[1] + 0.004 * (1 - v), p[2] * v]; }, { loopU: true });
    m.ink([0.05, 0.032, 0.02], 0.8, 0.3, IRON, 0.6).sheet(m.lod(32, 12), 2, (u, v) => at(u, v, 0.95), { loopU: true, uv: (u, v) => [u * 0.26, v * 0.13] }); m.ink(...brass).tube(Array.from({ length: m.lod(32, 12) }, (_, i, n = m.lod(32, 12)) => at(i / n, 1, 1.01)), { r: 0.0024, loop: true, seg: m.lod(6, 3), steps: 1 });
    for (const s of [-1, 1]) { m.ink(...brass).tube([[s * 0.0325, -0.068, 0], [s * 0.046, -0.12, 0], [s * 0.057, -0.196, 0]], { r: 0.0034, oval: [1.5, 1], seg: m.lod(6, 4) }); if (m.q) for (const v of [0.12, 0.45, 0.8]) m.at({ p: [s * (sect(v).w + 0.004), sect(v).y, 0.006] }, () => m.ball(0.0042, { seg: 7 })); }
    const c = m.joint([0, -0.078, 0]); m.on(c, () => { m.ink([0.09, 0.06, 0.04], 0.6, 0.8, IRON, 0.6).tube([[0, -0.076, 0], [0, -0.19, 0]], { r: 0.0032, seg: 5 }); m.at({ p: [0, -0.2, 0] }, () => m.ball(0.013, { seg: m.lod(10, 6) })); }); return { swing: 1, length: 0.13, joints: [{ bone: c, k: 60, soft: 0.6 }] };
  },

  tire(m) {
    const L = 0.3, R = 0.305; hangingCord(m, -L, 0.0115, [ROPE_TAN, 0.95, 0, ROPE], { turns: 3, wide: 0.03, tail: 0.12 }); const y0 = -L - R + 0.01;
    m.ink(ROPE_TAN, 0.95, 0, ROPE); for (const s of [-1, 1]) m.tube(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; return [s * 0.017 + 0.006 * sin(a * 2), -L - 0.052 + cos(a) * 0.068, sin(a) * 0.106]; }), { r: 0.0115, loop: true, seg: m.lod(7, 4), steps: m.lod(2, 1) }); m.at({ p: [0, -L + 0.018, 0.012] }, () => m.ball([0.03, 0.026, 0.03], { seg: m.lod(9, 6) }));
    m.at({ p: [0, y0, 0], r: [0, 0.5, 0] }, () => {
      const prof = [[0.196, -0.062], [0.206, -0.075], [0.232, -0.09], [0.262, -0.0925], [0.287, -0.083], [0.3, -0.07], [R, -0.052], [R + 0.001, -0.03], [R + 0.001, -0.026], [R + 0.002, -0.004], [R + 0.002, 0.004], [R + 0.001, 0.026], [R + 0.001, 0.03], [R, 0.052], [0.3, 0.07], [0.287, 0.083], [0.262, 0.0925], [0.232, 0.09], [0.206, 0.075], [0.196, 0.062]], n = m.lod(84, 18), P = m.q ? prof : prof.filter((_, i) => [0, 2, 4, 6, 9, 10, 13, 15, 17, 19].includes(i));
      m.ink([0.022, 0.022, 0.023], 0.78, 0, RUBBER).sheet(n, P.length - 1, (u, v) => { const i = Math.round(v * (P.length - 1)), k = Math.round(u * n), p = P[i], a = u * TAU; let r = p[0]; if (m.q && i > 4 && i < 15) { const row = i < 8 ? 0 : i < 12 ? 1 : 2; if ((k + row * 2) % 4 === 0) r -= 0.0085; } if (m.q && (i === 7 || i === 12)) r -= 0.004; return [cos(a) * r, sin(a) * r, p[1]]; }, { loopU: true, flip: true, uv: (u, v) => [u * 1.8, v * 0.4], hard: false });
      m.ink([0.01, 0.01, 0.01], 0.95).sheet(m.lod(30, 12), m.lod(4, 2), (u, v) => { const a = u * TAU, w = v * 2 - 1; return [cos(a) * (0.197 + 0.09 * (1 - w ** 4)), sin(a) * (0.197 + 0.09 * (1 - w ** 4)), w * 0.062]; }, { loopU: true, flip: false }); m.ink([0.025, 0.025, 0.026], 0.7, 0, RUBBER); if (m.q) for (const s of [-1, 1]) for (const r of [0.222, 0.283]) m.tube(Array.from({ length: 24 }, (_, i) => [cos((i / 24) * TAU) * r, sin((i / 24) * TAU) * r, s * (r < 0.25 ? 0.0865 : 0.0855)]), { r: 0.0022, loop: true, seg: 4, steps: 2 });
    }); return { swing: 1, length: 0.58 };
  },

  cone(m) {
    const O = [0.88, 0.13, 0.006]; m.at({ r: [0, 0.4, 0] }, () => {
      const y = (v) => 0.015 - 0.445 * v, rad = (v) => lerp(0.021, 0.128, v), smear = (u, v) => smooth(0.52, 0.72, 0.5 + 0.5 * noise2(u * 9 + 3, v * 16)) * smooth(0.3, 0.9, v) * 0.55, tone = (c) => (u, p) => { const v = (0.015 - p[1]) / 0.445, k = 1 - smear(sin(u * TAU) + 1, v); return c.map((q) => q * k); };
      for (const [a, b, c, r] of [[0, 0.3, O, 0.42], [0.3, 0.52, WHITE, 0.3], [0.52, 0.64, O, 0.42], [0.64, 0.76, WHITE, 0.3], [0.76, 1, O, 0.42]]) { const k = c === WHITE ? 0.0012 : 0; m.ink(c, r, 0, PLAIN).lathe([1, 0.66, 0.33, 0].map((t) => { const v = lerp(a, b, t); return [rad(v) + k, y(v)]; }), { seg: m.lod(30, 12), tint: tone(c) }); }
      m.ink(O, 0.5).lathe([[0.021, 0.015], [0.0165, 0.017], [0.015, 0.01], [0.03, -0.06], [0.12, -0.43]], { seg: m.lod(24, 10), shade: () => 0.35 }); m.ink([0.03, 0.03, 0.032], 0.75, 0, RUBBER).at({ p: [0, -0.44, 0] }, () => { m.box(0.33, 0.022, 0.33, 0.009); if (m.q) for (const x of [-1, 1]) for (const z of [-1, 1]) m.at({ p: [x * 0.135, -0.014, z * 0.135] }, () => m.box(0.045, 0.012, 0.045, 0.004)); });
    }); return { swing: 0, length: 0.3, mount: 'cap' };
  },

  nest(m) {
    const r = new RNG(21), [hi, lo] = unpackAll(kevinPack);
    m.ink([0.1, 0.065, 0.035], 0.95, 0, STRAW).lathe([[0.004, 0.006], [0.05, 0.004], [0.078, 0.018], [0.09, 0.04], [0.086, 0.054], [0.072, 0.056], [0.058, 0.044], [0.035, 0.03], [0.004, 0.026]], { seg: m.lod(24, 8), uvR: 0.3, warp: (a, q, y) => [q * (1 + 0.09 * noise2(a * 2.2, y * 50)), y + 0.004 * noise2(a * 3.1, q * 60)], shade: ([q, y]) => (y > 0.02 && q < 0.07 ? 0.55 : 1) });
    for (let i = 0; i < m.lod(170, 10); i++) { const a = r.range(0, TAU), lie = r.range(0, 1), R = lerp(0.06, 0.096, sqrt(lie)) * r.range(0.92, 1.08), y = lie > 0.5 ? r.range(0.012, 0.056) : r.range(0.045, 0.062), l = r.range(0.025, 0.075), t = a + PI / 2 + r.range(-0.45, 0.45), up = r.range(-0.22, 0.26), bend = r.range(0.66, 0.92), c = r.pick([[0.16, 0.105, 0.06], [0.1, 0.066, 0.04], [0.27, 0.2, 0.11], [0.2, 0.17, 0.13]]); m.ink(c, 0.92, 0, STRAW).tube([[-1, -1], [0, 0], [1, 1]].map(([k, s]) => { const q = R * (k ? bend + 0.1 : 1); return [cos(a) * q + cos(t) * l * k, y + up * l * s, sin(a) * q + sin(t) * l * k, r.range(0.0008, 0.0018) * (m.q ? 1 : 1.6)]; }), { seg: 3, steps: m.lod(2, 1), caps: false }); }
    if (m.q) for (let i = 0; i < 26; i++) { const a = r.range(0, TAU), q = r.range(0.02, 0.066), t = a + 1.4 + r.range(-0.6, 0.6); m.ink([0.36, 0.29, 0.16], 0.9, 0, STRAW).tube([[cos(a) * q, 0.034 + q * 0.3, sin(a) * q], [cos(a) * q + cos(t) * 0.02, 0.04 + q * 0.3, sin(a) * q + sin(t) * 0.02], [cos(a) * q + cos(t) * 0.036, 0.036 + q * 0.32, sin(a) * q + sin(t) * 0.036]], { r: 0.0008, seg: 3, steps: 2, caps: false }); }
    // Kevin stands on the rim, facing out. His bones are driven by the rig.
    const base = [0, 0.058, 0.03], J = kevinPack.bones.map((b) => b.pos), place = ([x, y, z]) => [base[0] - x, base[1] + y, base[2] - z], body = m.joint(base), parts = [body]; for (let i = 1; i < J.length; i++) parts.push(m.joint(place(J[i]), body));
    m.at({ p: base, r: [0, PI, 0] }, () => { m.baked(m.q ? hi : lo, parts, (x) => (x[1] > 0.5 ? [0.35, 0, PLAIN, 0] : [0.92, 0, FEATHER, 0])); m.on(parts[1], () => { m.ink([0.006, 0.006, 0.006], 0.05); for (const s of [-1, 1]) m.at({ p: [s * 0.0232, 0.1415, -0.0525] }, () => m.ball(0.0054, { seg: m.lod(8, 5) })); }); m.on(body, () => { m.ink([0.02, 0.019, 0.02], 0.6); for (const s of [-1, 1]) { m.tube([[s * 0.013, 0.036, 0.004], [s * 0.014, 0.016, 0.009], [s * 0.014, 0.0, 0.0]], { r: 0.0019, seg: 4, steps: 2 }); if (m.q) for (const t of [-0.6, 0, 0.6, PI]) m.tube([[s * 0.014, 0, 0], [s * 0.014 + sin(t) * 0.014, -0.0015, -cos(t) * 0.014]], { r: 0.0013, seg: 4, steps: 1 }); } }); });
    return { swing: 0, length: 0.03, mount: 'perch', kevin: { body: parts[0], head: parts[1], tail: parts[2], wingL: parts[3], wingR: parts[4] }, joints: parts.slice(1).map((bone) => ({ bone, held: true })) };
  },

  phone(m) {
    const L = 0.1; m.ink([0.75, 0.06, 0.16], 0.55, 0, WEB); const cord = [[0, 0.0135, 0], [-0.012, 0.004, 0.004], [-0.011, -0.03, 0.002], [-0.004, -0.07, 0], [0, -L, 0]]; m.tube(cord, { r: 0.0021, seg: m.lod(6, 4) }).tube(cord.map(([x, y, z]) => [-x, y, -z]), { r: 0.0021, seg: m.lod(6, 4) }); m.ink([0.02, 0.02, 0.02], 0.4).at({ p: [0, -0.062, 0] }, () => m.box(0.012, 0.011, 0.009, 0.003));
    const j = m.joint([0, -L, 0]); m.on(j, () => m.at({ p: [0, -L - 0.076, 0] }, () => {
      m.ink([0.03, 0.034, 0.042], 0.55, 0, RUBBER).box(0.0765, 0.154, 0.0112, 0.0052); m.ink([0.2, 0.21, 0.22], 0.25, 1).at({ p: [0, 0.077, 0] }, () => m.box(0.012, 0.004, 0.005, 0.001));
      m.ink([1, 1, 1], 0.05, 0, SCREEN).at({ p: [0, 0, 0.0057] }, () => m.box(0.0705, 0.1475, 0.0012, 0.0006, { uv: (ax, s, a, b) => inRect(RECT.phone, ax === 2 ? a : 0.02, ax === 2 ? b : 0.02) })); m.ink([0.01, 0.01, 0.012], 0.12, 0, PLAIN).at({ p: [-0.022, 0.056, -0.0062] }, () => { m.box(0.022, 0.026, 0.003, 0.0012); m.ink([0.03, 0.03, 0.05], 0.05, 0.4); if (m.q) for (const y of [-0.006, 0.006]) m.at({ p: [0, y, -0.0015] }, () => m.ball([0.0042, 0.0042, 0.0014], { seg: 9 })); });
      m.ink([0.95, 0.75, 0.05], 0.5).at({ p: [0.012, -0.03, -0.0058] }, () => m.ball([0.016, 0.016, 0.0006], { seg: m.lod(14, 8) }));
    })); return { swing: 1, length: 0.17, joints: [{ bone: j, k: 0, soft: 0.8 }], light: { color: 0x9db8ff, intensity: 0.35 } };
  },

  ring(m) {
    const [hi, lo] = unpackAll(duckPack); m.at({ p: [-0.046, -0.074, 0.075], r: [-0.7, PI - 0.55, 0, 'YXZ'] }, () => {
      m.baked(m.q ? hi : lo, [0], () => [0.24, 0, VINYL, 0]); for (const s of [-1, 1]) m.at({ p: [s * 0.056, 0.254, -0.276], r: [0.1, -s * 0.72, 0] }, () => { m.ink([0.75, 0.75, 0.72], 0.2, 0, VINYL).ball([0.0185, 0.023, 0.0065], { seg: m.lod(14, 6) }); m.ink([0.01, 0.01, 0.012], 0.15).at({ p: [s * 0.003, -0.002, -0.0035] }, () => m.ball([0.0115, 0.0155, 0.0055], { seg: m.lod(12, 5) })); });
      m.ink([0.7, 0.68, 0.6], 0.3, 0, VINYL).at({ p: [0.12, 0.083, 0.15], r: [0.2, 0, -0.3] }, () => m.lathe([[0.012, -0.004], [0.0105, 0.005], [0.006, 0.006], [0.0055, 0.017], [0.001, 0.018]], { seg: m.lod(10, 6) }));
    }); return { swing: 0.45, length: 0.22 };
  },

  cooler(m) {
    const body = m.joint([0, -0.13, 0]); m.ink(WHITE, 0.4).tube([[-0.197, -0.135, 0], [-0.199, -0.06, 0], [-0.185, -0.012, 0], [-0.14, 0, 0], [0, 0.002, 0], [0.14, 0, 0], [0.185, -0.012, 0], [0.199, -0.06, 0], [0.197, -0.135, 0]], { r: 0.0085, oval: [1.7, 0.75], up: [0, 0, 1], seg: m.lod(8, 5), steps: m.lod(3, 1) });
    m.on(body, () => m.at({ p: [0, -0.13, 0] }, () => {
      const RED = [0.5, 0.032, 0.02]; m.ink(RED, 0.36, 0, PAINT, 0.2).at({ p: [0, -0.115, 0] }, () => { m.box(0.366, 0.235, 0.24, 0.022); m.ink(RED.map((q) => q * 0.8), 0.4).at({ p: [0, -0.105, 0] }, () => m.box(0.374, 0.026, 0.248, 0.01)); if (m.q) for (const x of [-0.13, 0.13]) m.at({ p: [x, 0.0, 0.1215] }, () => m.box(0.012, 0.17, 0.006, 0.0028)); });
      m.ink([1, 1, 1], 0.42, 0, ATLAS).at({ p: [0, -0.112, 0.1212] }, () => m.sheet(1, 1, (u, v) => [(u - 0.5) * 0.215, (v - 0.5) * 0.108, 0], { uv: (u, v) => inRect(RECT.cooler, u, v) })); m.ink(WHITE, 0.4).at({ p: [0, -0.02, 0] }, () => { for (const s of [-1, 1]) m.at({ p: [s * 0.19, 0.012, 0], r: [0, 0, PI / 2] }, () => m.lathe([[0.02, -0.007], [0.02, 0.007], [0.001, 0.008]], { seg: m.lod(14, 8) })); }); m.at({ p: [-0.186, -0.2, 0.05], r: [0, 0, PI / 2] }, () => m.lathe([[0.011, 0], [0.011, 0.016], [0.001, 0.017]], { seg: m.lod(10, 6) }));
      // the lid never quite closes since the incident
      m.ink([0.05, 0.05, 0.055], 0.8).at({ p: [0, 0.003, 0] }, () => m.box(0.34, 0.004, 0.214, 0.001)); m.at({ p: [0, 0.006, -0.122], r: [-0.13, 0, 0.02] }, () => m.at({ p: [0, 0.018, 0.123] }, () => { m.ink(WHITE.map((q) => q * 0.95), 0.4, 0, PAINT, 0.05).box(0.378, 0.034, 0.252, 0.013); m.at({ p: [0, 0.016, 0] }, () => m.box(0.3, 0.012, 0.17, 0.006)); }));
      m.ink([0.62, 0.63, 0.64], 0.22, 1).at({ p: [0.085, 0.012, 0.108], r: [0.25, 0, PI / 2 - 0.22] }, () => m.lathe([[0.026, -0.06], [0.0325, -0.052], [0.0325, 0.05], [0.027, 0.058], [0.001, 0.056]], { seg: m.lod(18, 8), tint: (u, p) => (p[1] > -0.045 && p[1] < 0.049 ? [0.05, 0.22, 0.1] : [0.62, 0.63, 0.64]) }));
    })); return { swing: 0.6, length: 0.25, joints: [{ bone: body, k: 30, soft: 0.5 }] };
  },

  hammock(m) {
    const a = m.joint([0, -0.24, 0]), b = m.joint([0, -0.6, 0], a), wood = [[0.36, 0.21, 0.1], 0.55, 0, WOOD], cord = [[0.6, 0.55, 0.44], 0.9, 0, ROPE], n = m.lod(9, 5); m.ink(STEEL, 0.3, 1).tube(Array.from({ length: 10 }, (_, i) => [sin((i / 10) * TAU) * 0.019, -0.013 - cos((i / 10) * TAU) * 0.019, 0]), { r: 0.0032, loop: true, seg: m.lod(7, 4), steps: 1 });
    m.on(0, () => { m.ink(...cord); for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 0.4; m.tube([[x * 0.05, -0.031, 0], [x * 0.55, -0.14, 0.006 * sin(i * 2)], [x, -0.243, 0]], { r: 0.0024, seg: m.lod(5, 3), steps: 2, caps: false }); } }, a, (x, y) => smooth(-0.1, -0.24, y)); m.on(a, () => { m.ink(...wood).tube([[-0.225, -0.246, 0], [0.225, -0.246, 0]], { r: 0.0125, seg: m.lod(9, 5), sharp: true }); });
    const stripe = (u) => { const k = Math.floor(u * 15) % 5; return k === 0 ? [0.55, 0.075, 0.045] : k === 2 ? [0.045, 0.12, 0.2] : [0.68, 0.61, 0.47]; }, cloth = (u, v) => { const x = u * 2 - 1, pinch = 1 - 0.55 * smooth(0.25, 1, v), sag = sin(PI * u); return [x * 0.19 * pinch + 0.03 * sin(v * 5) * v, -0.262 - v * 0.55 - 0.05 * v * sag, 0.045 * sag * smooth(0, 0.4, v) + 0.03 * v * sin(x * 8 + v * 3) + 0.008 * noise2(x * 5, v * 9)]; };
    m.ink([0.68, 0.61, 0.47], 0.92, 0, CLOTH).on(a, () => m.sheet(m.lod(30, 15), m.lod(16, 5), cloth, { uv: (u, v) => [u * 0.4, v * 0.6], tint: stripe, shade: (u, v) => 0.75 + 0.25 * smooth(-0.02, 0.05, cloth(u, v)[2]) }), b, (x, y) => smooth(-0.42, -0.72, y)); m.on(b, () => { m.at({ p: [0.02, -0.87, 0.01], r: [0.1, 0.35, 0.32] }, () => m.ink(...wood).tube([[-0.225, 0, 0], [0.225, 0, 0]], { r: 0.0125, seg: m.lod(9, 5), sharp: true })); m.ink(...cord); for (let i = 0; i < m.lod(6, 3); i++) m.tube([[-0.06 + i * 0.03, -0.87 + i * 0.008, 0.02], [-0.03 + i * 0.02, -0.96, 0.03], [0.02 * sin(i * 2), -1.02 - 0.02 * (i % 3), 0.01 * cos(i * 3)]], { r: 0.0024, seg: m.lod(5, 3), steps: 2, caps: false }); });
    return { swing: 0.75, length: 0.45, joints: [{ bone: a, k: 4, soft: 0.4 }, { bone: b, k: 5, soft: 0.5 }] };
  },

  sign(m) {
    const S = 0.27, y0 = -S + 0.018, shots = m.q ? [[0.075, 0.09], [-0.11, -0.045]] : [];
    const bend = (x, y) => 0.02 * sin((x + y * 0.3) * 7) - 0.035 * smooth(0.12, 0.3, -y - x * 0.4) + shots.reduce((q, [a, b]) => q - 0.007 * Math.exp(-(((x - a) ** 2 + (y - b) ** 2) / 0.0003)), 0); m.at({ p: [0, y0, 0], r: [0.06, 0.2, 0.05] }, () => {
      const N = m.lod(16, 4), bare = [[0.42, 0.43, 0.44], 0.42, 0.9, PAINT, 0.1]; for (const s of [1, -1]) { m.ink(...(s > 0 ? [[1, 1, 1], 0.38, 0, ATLAS] : bare)); m.sheet(N, N, (u, v) => { const [a, b] = [u * 2 - 1, v * 2 - 1], rr = 0.11, ax = max(0, abs(a) - (1 - rr)) / rr, bx = max(0, abs(b) - (1 - rr)) / rr, q = hypot(ax, bx), f = q > 1 ? 1 / q : 1, A = sign(a) * (min(abs(a), 1 - rr) + ax * f * rr), B = sign(b) * (min(abs(b), 1 - rr) + bx * f * rr), x = ((A + B) * S) / 2, y = ((B - A) * S) / 2; return [x, y, bend(x, y) + s * 0.0011]; }, { flip: s < 0, uv: (u, v) => (s > 0 ? inRect(RECT.sign, u, v) : [u * 0.4, v * 0.4]) }); }
      m.ink([0.08, 0.075, 0.07], 0.5, 0.6, IRON, 0.5); for (const [x, y] of [[0, S - 0.02], [0, -S + 0.05], ...shots]) m.at({ p: [x, y, bend(x, y) + 0.002], r: [PI / 2, 0, 0] }, () => (y > S - 0.03 || y < -0.2 ? m.lathe([[0.009, -0.002], [0.009, 0.003], [0.005, 0.0045], [0.001, 0.0045]], { seg: m.lod(8, 6) }) : m.ink([0.004, 0.004, 0.004], 1).lathe([[0.0068, 0.0004], [0.001, 0.0006]], { seg: 9 }).ink([0.6, 0.6, 0.62], 0.3, 1).tube(Array.from({ length: 9 }, (_, i) => [cos((i / 9) * TAU) * 0.0076, 0.001, sin((i / 9) * TAU) * 0.0076]), { r: 0.0016, loop: true, seg: 4, steps: 1 })));
      // what is left of the post
      m.ink([0.27, 0.23, 0.18], 0.9, 0, WOOD).at({ p: [0.004, -0.17, -0.034] }, () => { m.box(0.05, 0.42, 0.05, 0.004); for (let i = 0; i < m.lod(9, 3); i++) m.at({ p: [((i % 3) - 1) * 0.016, -0.208, (Math.floor(i / 3) - 1) * 0.016], r: [0.06 * noise2(i, 1), i, 0.06 * noise2(i, 4)] }, () => m.lathe([[0.001, -0.03 - 0.05 * abs(noise2(i * 1.7, 9))], [0.009, 0.004]], { seg: 4 })); });
    }); return { swing: 0.75, length: 0.27 };
  },

  disco(m) {
    const R = 0.1, y0 = -0.235, j = m.joint([0, y0, 0]); chainLinks(m.ink(STEEL, 0.25, 1), [0, 0.006, 0], m.lod(6, 4), m.lod(0.028, 0.044), 0.0026); m.on(j, () => m.at({ p: [0, y0, 0] }, () => {
      m.ink([0.3, 0.31, 0.33], 0.3, 1).at({ p: [0, R - 0.004, 0] }, () => m.lathe([[0.024, 0], [0.024, 0.012], [0.01, 0.016], [0.006, 0.026], [0.001, 0.027]], { seg: m.lod(16, 8) })); m.ink([0.02, 0.02, 0.022], 0.7).ball(R * 0.972, { seg: m.lod(24, 12) });
      const rows = m.lod(17, 9), r = new RNG(3), gap = 0.07; m.ink([0.82, 0.85, 0.9], 0.045, 1, MIRROR); for (let i = 0; i < rows; i++) { const a0 = PI * (i / rows - 0.5), a1 = PI * ((i + 1) / rows - 0.5), am = (a0 + a1) / 2, n = max(4, Math.round((TAU * cos(am) * R) / ((PI * R) / rows))); for (let k = 0; k < n; k++) { const t0 = ((k + gap) / n) * TAU, t1 = ((k + 1 - gap) / n) * TAU, tm = (t0 + t1) / 2, b0 = lerp(a0, a1, gap), b1 = lerp(a0, a1, 1 - gap), w = [r.range(-0.05, 0.05), r.range(-0.05, 0.05)], N = [cos(am + w[0]) * cos(tm + w[1]), sin(am + w[0]), cos(am + w[0]) * sin(tm + w[1])], P = [[t0, b0], [t0, b1], [t1, b1], [t1, b0]].map(([t, b]) => [cos(b) * cos(t) * R, sin(b) * R, cos(b) * sin(t) * R]), dim = r.chance(0.04) ? 0.25 : 1, id = P.map((p) => m.vert(p, N, 0, 0, m.c, dim)); m.quad(...id); } }
    })); return { swing: 0.8, length: 0.235, disco: [0, y0, 0], joints: [{ bone: j, spin: 0.8 }], light: { color: 0xdfe8ff, intensity: 0.5 } };
  },

  trap(m) {
    const iron = [RUST, 0.55, 0.85, IRON, 0.62], R = 0.118, seg = m.lod(8, 4); m.ink(...iron); for (const s of [-1, 1]) { m.tube(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * PI; return [cos(a) * R, -R + 0.006 + sin(a) * R * 1.02, s * (0.006 + 0.004 * sin(a))]; }), { r: 0.0082, oval: [1.7, 0.72], seg, steps: m.lod(2, 1) }); for (let i = 0; i < m.lod(11, 4); i++) { const a = PI * (0.1 + (0.8 * (i + (s > 0 ? 0.5 : 0))) / m.lod(11, 4)); m.at({ p: [cos(a) * (R - 0.004), -R + 0.006 + sin(a) * (R - 0.004) * 1.02, s * 0.006], r: [0, 0, a + PI / 2] }, () => m.lathe(m.q ? [[0.0062, -0.002], [0.0055, 0.006], [0.0008, 0.024]] : [[0.007, 0], [0.0008, 0.026]], { seg: m.lod(6, 4) })); } }
    m.tube([[-0.15, -R - 0.004, 0], [0.15, -R - 0.004, 0]], { r: 0.0115, oval: [1.5, 0.5], seg, sharp: true, up: [0, 1, 0] }).tube([[0, -R - 0.006, -0.07], [0, -R - 0.006, 0.07]], { r: 0.011, oval: [1.4, 0.5], seg, sharp: true, up: [0, 1, 0] }); m.at({ p: [0, -R + 0.014, 0] }, () => m.lathe([[0.036, -0.002], [0.037, 0.002], [0.005, 0.0045]], { seg: m.lod(18, 8) })); m.tube([[0, -R - 0.004, 0], [0, -R + 0.014, 0]], { r: 0.004, seg: 5 });
    for (const s of [-1, 1]) { m.at({ p: [s * R, -R + 0.04, 0] }, () => m.tube([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [sin((k / 8) * TAU) * 0.016, 0.0, cos((k / 8) * TAU) * 0.021]), { r: 0.0068, loop: true, oval: [1, 1.5], seg, steps: 1 })); m.tube([[s * (R + 0.012), -R + 0.04, 0], [s * (R + 0.05), -R + 0.04, 0], [s * (R + 0.095), -R + 0.016, 0], [s * (R + 0.113), -R - 0.005, 0], [s * (R + 0.098), -R - 0.024, 0], [s * (R + 0.05), -R - 0.019, 0], [s * (R - 0.004), -R - 0.012, 0]], { r: 0.0115, oval: [1.9, 0.42], up: [0, 1, 0], seg, steps: m.lod(3, 1) }); }
    const c = m.joint([0.02, -R - 0.02, 0]), size = m.lod(0.04, 0.066), y1 = -R - 0.032 - m.lod(5, 3) * size * LINK, d = m.joint([0.02, y1, 0], c); m.on(c, () => chainLinks(m, [0.02, -R - 0.032, 0], m.lod(5, 3), size, 0.0042)); m.on(d, () => { const y = chainLinks(m, [0.02, y1, 0], m.lod(4, 2), size, 0.0042); m.at({ p: [0.02, y - 0.02, 0] }, () => m.tube([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [sin((k / 8) * TAU) * 0.026, cos((k / 8) * TAU) * 0.026, 0]), { r: 0.0048, loop: true, seg, steps: m.lod(2, 1) })); });
    return { swing: 0.55, length: 0.15, joints: [{ bone: c, k: 0, soft: 0.7 }, { bone: d, k: 0, soft: 0.8 }] };
  },

  wreath(m) {
    const r = new RNG(12), R = 0.145, y0 = -R + 0.02, eaten = (a) => { const d = abs(Math.atan2(sin(a - 0.62), cos(a - 0.62))); return smooth(0.42, 0.3, d); }, P = (a, q = 0, b = 0) => [cos(a) * (R + cos(b) * q), y0 + sin(a) * (R + cos(b) * q), sin(b) * q];
    m.ink([0.15, 0.09, 0.045], 0.9, 0, WOOD).tube(Array.from({ length: 20 }, (_, i) => P((i / 20) * TAU, 0.004, i * 2.4)), { r: 0.0065, loop: true, seg: m.lod(7, 4), steps: m.lod(2, 1) }); m.ink([0.014, 0.04, 0.015], 0.95, 0, NEEDLE).sheet(m.lod(40, 16), m.lod(8, 5), (u, v) => { const a = u * TAU, b = v * TAU, q = 0.034 * (1 - eaten(a)) * (0.8 + 0.3 * noise2(a * 6, b)); return P(a, max(0.003, q), b); }, { loopU: true, loopV: true, flip: true });
    for (let i = 0; i < m.lod(1500, 130); i++) { const a = r.range(0, TAU); if (eaten(a) > r.next() * 0.9 + 0.05) continue; const b = r.range(-0.4, PI + 0.4), base = P(a, 0.02, b), l = r.range(0.034, 0.062) * (m.q ? 1 : 1.25), lean = r.range(0.35, 1.0), t = [-sin(a), cos(a), 0], o = [cos(a) * cos(b), sin(a) * cos(b), sin(b)], tip = base.map((q, k) => q + (t[k] * lean + o[k] * 0.72) * l), w = m.q ? 0.0021 : 0.0052, side = [t[1] * o[2] - t[2] * o[1], t[2] * o[0] - t[0] * o[2], t[0] * o[1] - t[1] * o[0]], g = r.range(0.6, 1.5), c = [0.03 * g, 0.105 * g, 0.034 * g], n = o; m.ink(c, 0.75, 0, NEEDLE); const id = [m.vert(base.map((q, k) => q - side[k] * w), n, 0, 0, c, 0.45), m.vert(base.map((q, k) => q + side[k] * w), n, 0, 0, c, 0.45), m.vert(tip, n, 0, 0, c, 1.5)]; m.tri(...id); }
    m.ink([0.55, 0.012, 0.012], 0.2); for (let i = 0; i < m.lod(9, 4); i++) { const a = 1.5 + i * 0.66 + r.range(-0.15, 0.15); if (eaten(a) > 0.2) continue; for (let k = 0; k < m.lod(3, 1); k++) m.at({ p: P(a + k * 0.075, 0.034, 1.1 + k * 0.5) }, () => m.ball(m.lod(0.0072, 0.01), { seg: m.lod(9, 5) })); }
    m.ink([0.83, 0.53, 0.16], 0.14, 1); for (const a of [2.6, 3.7, 5.6]) m.at({ p: P(a, 0.036, 1.35) }, () => m.ball(0.0145, { seg: m.lod(14, 6) }));
    // velvet ribbon: gathered into pleats at the knot, opening up into loops and two swallow-tails
    const ribbon = (pts, w, { loop = 0, dx = 0, dy = 1 }) => {
      const path = (u) => { const n = pts.length - 1, i = min(n - 1, Math.floor(u * n)), t = u * n - i, a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(n, i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); }, tight = (u) => (loop ? 1 - sin(PI * u) ** 0.7 : 1 - smooth(0, 0.55, u)), pleat = (v) => cos((v - 0.5) * 14 + pts.length);
      m.sheet(m.lod(24, 6), m.lod(9, 1), (u, v) => { const q = path(u), g = tight(u), k = (v - 0.5) * w * (1 - 0.66 * g), notch = loop ? 0 : smooth(0.8, 1, u) * abs(v - 0.5) * 0.034; return [q[0] + k * dx, q[1] + k * dy - notch, q[2] + k * 0.25 + pleat(v) * (0.0011 + 0.0036 * g)]; }, { uv: (u, v) => [u * 0.15, v * 0.03],
        shade: (u, v) => (0.3 + 0.7 * smooth(0, 0.2, loop ? min(u, 1 - u) : u)) * (0.74 + 0.3 * pleat(v)) * (loop && u > 0.55 ? 0.45 : 1) * (1 + 0.25 * noise2(u * 9, v * 2)), tint: (u, v) => (m.q && (v < 0.05 || v > 0.95) ? [0.5, 0.3, 0.08] : [0.47, 0.012, 0.016]) });
    };
    m.at({ p: [0, y0 - R - 0.004, 0.036] }, () => { m.ink([0.47, 0.012, 0.016], 0.55, 0, CLOTH); for (const s of [-1, 1]) { ribbon([[0, 0, 0.006], [s * 0.03, 0.02, 0.026], [s * 0.066, 0.02, 0.022], [s * 0.074, -0.003, 0.004], [s * 0.036, -0.012, -0.004], [0, 0, 0]], 0.042, { loop: 1 }); ribbon([[s * 0.003, -0.004, 0.006], [s * 0.017, -0.038, 0.018], [s * 0.026, -0.074, 0.006], [s * 0.045, -0.112, 0.014]], 0.034, { dx: 1, dy: 0.15 }); } m.at({ p: [0, 0.001, 0.012] }, () => m.sheet(m.lod(14, 6), m.lod(8, 3), (u, v) => { const a = u * TAU, y = v * 2 - 1, w = sqrt(max(0, 1 - y * y * 0.8)) * (1 + 0.07 * cos(a * 7)); return [cos(a) * 0.0125 * w, y * 0.0155, sin(a) * 0.0105 * w]; }, { loopU: true, flip: true, shade: (u) => 0.75 + 0.25 * cos(u * TAU * 7) })); });
    return { swing: 0.6, length: 0.16 };
  },

  pants(m) {
    const BLUE = [0.062, 0.1, 0.19], legs = [-1, 1].map((s) => { const a = m.joint([s * 0.09, -0.27, 0]), b = m.joint([s * 0.1, -0.62, 0], a); return { s, a, b }; });
    // Two legs that share an invisible seam: each ring starts as half of the waistband and rounds off below the crotch.
    for (const { s, a, b } of legs) {
      const len = s > 0 ? 1 : 0.97, ring = (u, v) => { const t = u * TAU, y = -0.012 - v * 0.985 * len, split = smooth(0.2, 0.34, v), hw = lerp(0.105, lerp(0.092, 0.072, smooth(0.35, 0.9, v)), split) * (1 + 0.12 * smooth(0.02, 0.18, v) * (1 - split)), hd = lerp(0.045, 0.036, v) * (1 + 0.35 * sin(PI * clamp(v * 3))), cx = s * lerp(0.1, 0.112 + 0.02 * v, split), c = cos(t), sn = sin(t), e = 0.75, fold = 0.007 * noise2(sn * 2.2 + s * 7, v * 15 + c) + 0.006 * sin(v * 34 + c * 2.4 + s) * smooth(0.45, 0.6, v) * smooth(0.95, 0.72, v); let x = cx + sign(c) * abs(c) ** e * hw * (1 + fold * 5), z = sign(sn) * abs(sn) ** 0.9 * (hd + fold) + 0.012 * sin(v * 5 + s); if (split < 1 && x * s < 0) x *= split; return [x, y, z]; };
      const wear = (u, v) => { const t = u * TAU, front = max(0, sin(t)), k = 0.35 * front * (Math.exp(-(((v - 0.56) / 0.1) ** 2)) + 0.8 * Math.exp(-(((v - 0.26) / 0.13) ** 2))) + 0.12 * smooth(0.96, 1, v), n = 1 + 0.12 * noise2(t * 3, v * 22), mud = smooth(0.8, 1, v + 0.1 * noise2(t * 2, 5 + s)); return BLUE.map((q, i) => lerp(lerp(q, [0.3, 0.37, 0.46][i], k) * n, [0.11, 0.075, 0.045][i], mud * 0.75)); };
      m.ink(BLUE, 0.9, 0, DENIM); m.on(0, () => m.sheet(m.lod(22, 9), m.lod(34, 9), ring, { loopU: true, flip: true, tint: wear, uv: (u, v) => [u * 0.46, v] }), a, (x, y) => smooth(-0.16, -0.36, y));
      for (let i = m.n - 1; i >= 0 && m.bone[i * 3 + 1] === a; i--) { const y = m.pos[i * 3 + 1]; if (y < -0.45) { m.bone[i * 3] = a; m.bone[i * 3 + 1] = b; m.bone[i * 3 + 2] = smooth(-0.48, -0.74, y); } }
      m.ink(BLUE.map((q) => q * 1.5), 0.9, 0, DENIM); if (m.q) m.on(b, () => m.tube(Array.from({ length: 16 }, (_, i) => ring(i / 16, 0.995).map((q, k) => (k === 1 ? q : q * 1.0))), { r: 0.0035, loop: true, seg: 5, steps: 1 }));
    }
    m.ink(BLUE.map((q) => q * 0.8), 0.9, 0, DENIM); const loopAt = (t, y, k = 1) => { const c = cos(t), sn = sin(t); return [sign(c) * abs(c) ** 0.75 * 0.207 * k, y, sign(sn) * abs(sn) ** 0.9 * 0.05 * k]; };
    m.ink([0.11, 0.05, 0.022], 0.5, 0, LEATHER).sheet(m.lod(40, 14), 1, (u, v) => loopAt(u * TAU, -0.008 - v * 0.034, 1.045), { loopU: true, flip: true, uv: (u, v) => [v * 0.034, u] }); m.ink([0.6, 0.47, 0.2], 0.25, 1).at({ p: [0.0, -0.025, 0.056] }, () => m.tube([[-0.027, 0.021, 0], [0.027, 0.021, 0], [0.027, -0.021, 0], [-0.027, -0.021, 0]], { r: 0.0034, loop: true, sharp: true, seg: m.lod(6, 4) }).tube([[0.024, 0, 0.002], [-0.026, 0, 0.005]], { r: 0.0024, seg: 5 })); m.ink([0.11, 0.05, 0.022], 0.5, 0, LEATHER).sheet(m.lod(8, 3), 1, (u, v) => [-0.03 - u * 0.1, -0.012 - v * 0.03 - u * u * 0.05, 0.062 + 0.02 * sin(u * 3)], { uv: (u, v) => [v * 0.03, u * 0.1] });
    if (m.q) { m.ink([0.2, 0.13, 0.05], 0.9, 0, CLOTH); for (const s of [-1, 1]) m.tube([[s * 0.075, -0.046, 0.0545], [s * 0.1, -0.095, 0.064], [s * 0.15, -0.118, 0.062], [s * 0.196, -0.11, 0.032]], { r: 0.0014, seg: 4, caps: false }); m.tube([[0.004, -0.045, 0.055], [0.006, -0.13, 0.064], [0.0, -0.2, 0.05]], { r: 0.0014, seg: 4, caps: false }); m.ink(BLUE.map((q) => q * 0.7), 0.9, 0, DENIM); for (const t of [0.7, 1.25, 1.9, 2.45, 4.2, 5.2]) { const p = loopAt(t, -0.025, 1.07); m.at({ p }, () => m.box(0.01, 0.052, 0.006, 0.002)); } }
    // one pocket turned inside out
    m.ink([0.66, 0.63, 0.55], 0.95, 0, CLOTH).sheet(m.lod(8, 3), m.lod(8, 3), (u, v) => { const x = u * 2 - 1; return [0.17 + x * 0.036 * sqrt(max(0, 1 - (v * 0.96) ** 4)) + v * 0.02, -0.1 - v * 0.115, 0.06 + 0.014 * sin(PI * v) * (1 - x * x) + 0.004 * noise2(x * 3, v * 5)]; }); return { swing: 0.7, length: 0.4, joints: legs.flatMap(({ a, b }) => [{ bone: a, k: 9, soft: 0.35 }, { bone: b, k: 5, soft: 0.45 }]) };
  },
};
export const LOOT_IDS = Object.keys(BUILD);

const cache = new Map();
/** Shared geometry and rigging notes: {geometry, bones: [[x, y, z, parent]], info: {swing, length, joints, light, ...}}. detail 0 or 1. */
export function lootModel(id, detail = 1) {
  const key = id + detail; let e = cache.get(key); if (e || !BUILD[id]) return e || null; const m = new Model(detail > 0 ? 1 : 0), info = BUILD[id](m); e = { geometry: m.geometry(), bones: m.bones, info }; cache.set(key, e); return e;
}
/** One item as a Group. Origin = the point that hooks over a tine, the thing hangs toward -Y, its best side faces +Z. Real size in metres.
 *  detail: 0 third person (up to about 700 triangles), 1 first person. Geometry and material are shared between copies; do not edit them.
 *  userData: {swing: 0 rigid .. 1 loose, length: m from hook to centre of mass, light?: {color, intensity}, mount?: 'cap' jammed over a tine tip | 'perch' stands on top} */
export function buildLoot(id, { detail = 1 } = {}) {
  const g = new THREE.Group(), e = lootModel(id, detail); g.name = 'loot:' + id; if (!e) return g; const mesh = new THREE.Mesh(e.geometry, lootMaterial()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); const { swing, length, light, mount } = e.info; g.userData = { swing, length, ...(light && { light }), ...(mount && { mount }) }; return g;
}
