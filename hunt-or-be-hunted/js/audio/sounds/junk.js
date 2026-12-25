// What each thing hanging on your rack sounds like when you move. Ids match content/loot.js. Played on footfalls, so all of them are short and quiet,
// except the cowbell, which has never been quiet in its life.
import { TAU, decay, pitchCurve } from '../dsp.js';
import { parts } from './impact.js';

const hang = (sec, fn, o = {}) => (K, i) => { const x = K.buf(sec); fn(K, x, 1 + [0, -0.06, 0.05][i % 3], i); if (o.k) K.drive(K.norm(x, 1), o.k); return K.fin(x, { hp: o.hp ?? 90, peak: 0.8, a: 0.0004, r: 0.05 }); };
const ding = (K, x, at, f, t60, g) => K.ring(x, at, [[f, t60, 1], [f * 1.004, t60 * 0.8, 0.5], [f * 2.76, t60 * 0.4, 0.4], [f * 5.4, t60 * 0.18, 0.2]], g, 0.0003);

const make = {
  cap: hang(0.2, (K, x, t) => { K.puff(x, 0, 0.09, 'bp', 620 * t, 0.8, 1, 0.006); }),
  /** Twenty small glass bulbs that were not consulted. */
  lights: hang(0.7, (K, x) => { let q = 0; for (let k = 0; k < 7; k++) { ding(K, x, q, K.pick([3136, 3520, 3951, 4699, 5274, 6272]) * K.rand(0.99, 1.01), K.rand(0.14, 0.4), K.rand(0.2, 0.7)); q += K.rand(0.008, 0.07); } }, { hp: 900 }),
  chair: hang(0.5, (K, x, t) => { for (const [q, g] of [[0, 1], [0.045, 0.6], [0.11, 0.4]]) K.ring(x, q + 0.01 * K.r(), [[870 * t, 0.12, 1], [1710 * t, 0.09, 0.7], [2920 * t, 0.06, 0.6], [4650 * t, 0.03, 0.3]], g * 0.7, 0.0003); K.puff(x, 0.02, 0.12, 'bp', 420, 0.8, 0.5, 0.01); }),
  pan: hang(0.95, (K, x, t) => { K.ring(x, 0, [[388 * t, 0.8, 1], [392.4 * t, 0.7, 0.7], [1105 * t, 0.5, 0.75], [2160 * t, 0.3, 0.45], [3480 * t, 0.16, 0.3]], 0.9, 0.0004); K.puff(x, 0, 0.02, 'bp', 1800, 0.8, 0.8, 0.0003); }),
  net: hang(0.35, (K, x, t) => { K.grains(x, 0, 0.3, 90, { f: [1500, 6000], g: 0.4, power: 2, fade: 0.8 }); K.puff(x, 0, 0.2, 'bp', 1900 * t, 0.6, 0.35, 0.03); }),
  /** Dented steel, folded and riveted: two clashing notes and a very short temper. */
  cowbell: hang(0.62, (K, x, t, i) => { const f = 540 * t; for (const [q, g] of i === 1 ? [[0, 1]] : [[0, 1], [0.085, 0.42]]) { K.ring(x, q, [[f, 0.42, 1], [f * 1.482, 0.36, 0.95], [f * 2.31, 0.2, 0.5], [f * 3.63, 0.13, 0.45], [f * 5.2, 0.07, 0.3], [f * 7.7, 0.04, 0.2]], g, 0.0002); K.puff(x, q, 0.014, 'bp', 2600, 0.7, g, 0.0002); } }, { k: 1.6 }),
  tire: hang(0.45, (K, x, t) => { K.sine(x, 0, 0.4, (q) => 96 * t * (1 + 0.12 * Math.sin(TAU * 11 * q) * Math.exp(-q * 7)), decay(0.28, 1, 0.003), [[2, 0.45], [3.1, 0.25]]); K.puff(x, 0, 0.09, 'bp', 480, 0.9, 3, 0.002); }, { hp: 50, k: 1.8 }),
  /** Hollow, orange, municipal. */
  cone: hang(0.32, (K, x, t) => { K.ring(x, 0, [[236 * t, 0.13, 1], [472 * t, 0.1, 0.8], [905 * t, 0.06, 0.6], [1530 * t, 0.035, 0.35]], 1, 0.0006); K.puff(x, 0, 0.03, 'bp', 1300, 0.8, 0.8, 0.0006); }),
  /** Kevin. */
  nest: hang(0.34, (K, x, t, i) => { const p = [[[0, 5200], [0.05, 4300], [0.09, 5600]], [[0, 4100], [0.03, 6100], [0.08, 4800]], [[0, 5600], [0.04, 5000], [0.07, 5900]]][i % 3]; for (const q of i === 1 ? [0] : [0, 0.13]) K.sine(x, q, 0.095, pitchCurve(p), (u) => Math.sin(Math.PI * Math.min(1, u / 0.095)) ** 0.7, [[2, 0.12]]); }, { hp: 1500 }),
  phone: hang(0.24, (K, x, t) => { K.ring(x, 0, [[1240 * t, 0.05, 1], [2900 * t, 0.03, 0.6], [4300 * t, 0.02, 0.4]], 0.9, 0.0003); K.ring(x, 0.06, [[1420 * t, 0.04, 1]], 0.35, 0.0003); }),
  /** An inflatable duck under mild pressure. */
  ring: hang(0.4, (K, x, t, i) => { const y = K.buf(0.36), f0 = pitchCurve([[0, 520 * t], [0.1, 1150 * t], [0.24, 760 * t], [0.36, 940 * t]]); K.saw(y, 0, 0.36, (q) => f0(q) * (1 + 0.04 * Math.sin(TAU * 37 * q)), (q) => Math.sin(Math.PI * Math.min(1, q / 0.34)) * (0.6 + 0.4 * Math.sin(TAU * 24 * q + i)), 0.3); K.filt(y, 'bp', 1700, 1.4); K.add(x, y, 0, 1); K.puff(x, 0, 0.05, 'bp', 300, 1, 0.7, 0.003); }, { hp: 160 }),
  cooler: hang(0.7, (K, x, t) => { K.ring(x, 0, [[168 * t, 0.12, 1], [302 * t, 0.09, 0.7], [560 * t, 0.05, 0.4]], 0.9, 0.0006); let q = 0.02; for (let k = 0; k < 9; k++) { K.ring(x, q, [[K.rand(1900, 4600), 0.045, 1], [K.rand(4800, 7600), 0.03, 0.5]], K.rand(0.15, 0.5), 0.0003); q += K.rand(0.01, 0.07); } parts.bubbles(K, x, 0.05, 0.4, 6, 300, 800, 0.2); }),
  hammock: hang(0.5, (K, x, t) => { const y = K.buf(0.42); let ph = 0; for (let j = 0; j < y.length; j++) { ph += (62 * t * (0.8 + 0.5 * K.r())) / K.sr; if (ph > 1) { ph -= 1; y[j] = 0.5 + 0.5 * K.r(); } } K.filt(y, 'bp', 820 * t, 4); K.env(y, [[0, 0], [0.1, 1], [0.42, 0]]); K.add(x, y, 0, 6); K.puff(x, 0, 0.16, 'bp', 520, 0.7, 0.5, 0.03); }),
  /** Sheet aluminium flexing: wub. */
  sign: hang(1, (K, x, t) => { const m = K.plate(16, 150 * t, 4800, 0.85, 0.35); K.ring(x, 0, m, 0.5, 0.001); for (let j = 0; j < x.length; j++) { const q = j / K.sr; x[j] *= 0.62 + 0.38 * Math.sin(TAU * (8.5 - 2 * q) * q); } K.puff(x, 0, 0.03, 'bp', 1400, 0.7, 0.8, 0.0005); }),
  disco: hang(0.8, (K, x, t) => { let q = 0; for (let k = 0; k < 12; k++) { K.ring(x, q, [[K.rand(3600, 9800), K.rand(0.05, 0.25), 1]], K.rand(0.1, 0.4), 0.0003); q += K.rand(0.004, 0.05); } K.ring(x, 0, [[640 * t, 0.1, 1]], 0.4, 0.0005); }, { hp: 500 }),
  /** Chain, spring, teeth. */
  trap: hang(0.55, (K, x, t) => { let q = 0; for (let k = 0; k < 8; k++) { const f = K.rand(1700, 3500); K.ring(x, q, [[f, 0.06, 1], [f * 1.57, 0.045, 0.7], [f * 2.63, 0.02, 0.4]], K.rand(0.25, 0.8), 0.0002); q += K.rand(0.012, 0.06); } K.ring(x, 0.01, [[610 * t, 0.16, 1], [1330 * t, 0.1, 0.6]], 0.6, 0.0004); }),
  /** Six brass jingle bells, as on a horse. Do not mention the horse. */
  wreath: hang(0.6, (K, x) => { let q = 0; for (let k = 0; k < 10; k++) { const f = K.rand(4200, 7600); K.ring(x, q, [[f, 0.12, 1], [f * 1.31, 0.09, 0.8], [f * 1.72, 0.06, 0.5]], K.rand(0.15, 0.55), 0.0003); q += K.rand(0.008, 0.045); } }, { hp: 1200 }),
  pants: hang(0.3, (K, x, t) => { K.puff(x, 0, 0.07, 'bp', 480 * t, 0.8, 1.2, 0.004); K.puff(x, 0.02, 0.15, 'bp', 1700 * t, 0.6, 0.5, 0.015); K.ring(x, 0.03, [[3300 * t, 0.05, 1], [5100 * t, 0.03, 0.5]], 0.16, 0.0004); }),
};
/** How loud each one is while you walk. The rest of the mix has to live with these for a whole season. */
const LOUD = { cap: 0.1, lights: 0.149, chair: 0.2, pan: 0.22, net: 0.12, cowbell: 0.286, tire: 0.32, cone: 0.24, nest: 0.0953, phone: 0.757, ring: 0.17, cooler: 0.24, hammock: 0.18, sign: 0.24, disco: 0.13, trap: 0.24, wreath: 0.15, pants: 0.12 };
export default Object.fromEntries(Object.keys(make).map((id) => ['j_' + id, { n: 3, sr: 32000, g: LOUD[id], pr: 3, ref: 5, wet: 0.08, jit: 0.05, late: 1, make: make[id] }]));
