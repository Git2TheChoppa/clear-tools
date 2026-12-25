// Large animals. Each entry: how loud and far it plays (see voices.js for the fields) and make(K, variant) -> samples.
import { curve, pitchCurve, TAU } from '../dsp.js';
import { throat } from '../vox.js';

/** Lips flapping in a tired breath. Horses do it on purpose, a moose does it after shouting. */
function raspberry(K, sec, rate = 24, level = 1) { const x = K.pink(sec), sr = K.sr; let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / sr; ph += (rate * (1 - 0.35 * (t / sec))) / sr; const f = ph % 1; x[i] *= f < 0.4 ? Math.sin((Math.PI * f) / 0.4) ** 0.6 : 0.08; } K.filt(x, 'lp', 1500, 0.8); K.filt(x, 'pk', 420, 1.2, 9); return K.gain(K.env(x, [[0, 0], [0.04, 1], [sec * 0.5, 0.6], [sec, 0]]), level * 3); }
/** Air through a nose the size of a boot. */
function nose(K, sec, env, { flutter = 0, rate = 28, tone = 1 } = {}) { const x = K.noise(sec), sr = K.sr; if (flutter) for (let i = 0; i < x.length; i++) { const p = ((i / sr) * rate * (1 + 0.15 * Math.sin((i / sr) * 9))) % 1; x[i] *= 1 - flutter * (p < 0.5 ? 0 : 1) * (0.75 + 0.25 * Math.sin(i * 0.01)); } const y = x.slice(); K.filt(x, 'bp', 420 * tone, 1.1); K.filt(y, 'bp', 1150 * tone, 0.9); for (let i = 0; i < x.length; i++) x[i] = x[i] * 1.9 + y[i] * 0.85; K.filt(x, 'lp', 4200); return K.env(x, env); }

const BELLOW = [
  // the classic: huge, then the voice breaks like a teenager's
  { sec: 2.1, f: [[0, 88], [0.18, 128], [0.5, 158], [1.0, 150], [1.2, 136], [1.235, 305], [1.33, 318], [1.36, 112], [1.7, 84], [2.1, 62]], a: [[0, 0], [0.07, 0.75], [0.35, 1], [1.05, 0.95], [1.21, 0.7], [1.26, 0.5], [1.34, 0.5], [1.38, 0.9], [1.65, 0.45], [1.95, 0]], rasp: [1.62, 0.55] },
  // starts over halfway through
  { sec: 2.0, f: [[0, 96], [0.16, 150], [0.42, 138], [0.55, 105], [0.68, 112], [0.85, 176], [1.25, 160], [1.6, 118], [2.0, 70]], a: [[0, 0], [0.05, 0.9], [0.4, 0.85], [0.53, 0.12], [0.66, 0.15], [0.78, 1], [1.2, 1], [1.55, 0.6], [1.95, 0]], rasp: null },
  // trails off into a goat
  { sec: 2.3, f: [[0, 84], [0.22, 140], [0.7, 152], [1.1, 146], [1.7, 128], [2.3, 98]], a: [[0, 0], [0.08, 0.8], [0.4, 1], [1.0, 0.95], [1.8, 0.5], [2.25, 0]], goat: 1.05, rasp: null },
  // ends in a very small noise
  { sec: 2.05, f: [[0, 92], [0.2, 142], [0.6, 160], [1.15, 140], [1.4, 92], [1.52, 80], [1.66, 560], [1.8, 640], [1.9, 590], [2.05, 560]], a: [[0, 0], [0.06, 0.8], [0.35, 1], [1.05, 0.9], [1.4, 0.35], [1.52, 0], [1.64, 0], [1.68, 0.32], [1.84, 0.25], [1.92, 0]], rasp: null },
];
function* bellow(K, i) {
  const b = BELLOW[i], f0 = pitchCurve(b.f), a = curve(b.a), open = curve([[0, 0.72], [0.35, 1.45], [b.sec * 0.6, 1.3], [b.sec, 0.85]]), goat = (t) => (b.goat && t > b.goat ? Math.min(1, (t - b.goat) * 3) : 0);
  const x = yield* throat(K, { sec: b.sec, L: 0.4, f0: (t) => f0(t) * (1 + 0.11 * goat(t) * Math.sin(TAU * 8.5 * t)), amp: (t) => a(t) * (1 - 0.55 * goat(t) * (0.5 + 0.5 * Math.sin(TAU * 8.5 * t + 1))), air: (t) => 0.1 + 0.3 * a(t), rough: (t) => 0.42 * a(t) + 0.08, sub: (t) => 0.42 * Math.min(1, a(t) * 1.2), shape: (t, k) => (k === 0 ? open(t) : k === 1 ? 0.85 + 0.25 * open(t) : 1), tilt: 3400, oq: 0.5, bw: 0.9, rasp: [0.2, 2500, 0.7] });
  if (b.rasp) K.add(x, raspberry(K, b.rasp[1], 21, 0.35 * K.peak(x)), b.rasp[0]); K.filt(x, 'pk', 230, 0.8, 3); K.filt(x, 'pk', 1500, 0.8, 6); K.norm(x, 1); K.drive(x, 1.9); return K.fin(x, { hp: 45, peak: 0.95, r: 0.05 });
}

/** One goose, close. A nasal shout that cracks upward halfway, as if it had just thought of something worse. */
function* honk(K, i) {
  const d = [0.3, 0.36, 0.27, 0.42][i], f = [292, 270, 310, 262][i], x = K.buf(d + 0.1), y = yield* throat(K, { sec: d, L: 0.115, f0: pitchCurve([[0, f * 0.86], [0.03, f], [d * 0.26, f * 1.04], [d * 0.34, f * 1.66], [d * 0.72, f * 1.6], [d, f * 1.2]]), amp: curve([[0, 0], [0.012, 0.8], [d * 0.27, 0.75], [d * 0.36, 1], [d * 0.75, 0.9], [d, 0]]), air: 0.16, rough: (t) => (t < d * 0.34 ? 0.5 : 0.16), tilt: 4600, oq: 0.42, rasp: [0.3, 2900, 0.9] });
  K.add(x, y); K.filt(x, 'pk', 1180, 1.3, 8); K.filt(x, 'pk', 2650, 1.6, 6); K.filt(x, 'nt', 700, 1.2); K.drive(K.norm(x, 1), 1.8); return K.fin(x, { hp: 230, peak: 0.88, r: 0.03 });
}
/** A bicycle tyre with opinions. */
const hiss = (K, i) => { const s = i ? 1.1 : 0.8, x = K.noise(s), sr = K.sr; K.sweep(x, 'bp', [[0, 1900], [s * 0.4, 2900], [s, 2300]], 0.9); for (let j = 0; j < x.length; j++) { const t = j / sr; x[j] *= 0.85 + 0.15 * Math.sin(260 * t + 3 * Math.sin(31 * t)); } K.env(x, [[0, 0], [0.05, 0.8], [s * 0.4, 1], [s * 0.8, 0.6], [s, 0]]); return K.fin(x, { hp: 700, peak: 0.6, r: 0.05 }); };

export default {
  bellow: { n: 4, sr: 24000, g: 0.754, pr: 8, ref: 8, wet: 0.55, echo: 0.5, jit: 0.03, first: 1, make: bellow },
  /** One strong blow through the nose, nostrils flapping. */
  snort: { n: 4, sr: 24000, g: 0.366, pr: 5, ref: 5, wet: 0.12, jit: 0.07, first: 1, make: (K, i) => K.fin(K.drive(K.norm(nose(K, 0.34 + 0.08 * (i % 3), [[0, 0], [0.012, 1], [0.09, 0.75], [0.2, 0.35], [0.34 + 0.08 * (i % 3), 0]], { flutter: i % 2 ? 0.65 : 0.25, rate: 26 + i * 3, tone: 0.9 + 0.06 * i }), 1), 1.6), { hp: 90, peak: 0.85 }) },
  breathIn: { n: 3, sr: 24000, g: 0.16, pr: 2, ref: 3, wet: 0.05, jit: 0.05, make: (K, i) => K.fin(nose(K, 0.5, [[0, 0], [0.12, 0.5], [0.33, 1], [0.42, 0.7], [0.5, 0]], { tone: 1.35 + 0.08 * i }), { hp: 200, peak: 0.6 }) },
  breathOut: { n: 3, sr: 24000, g: 0.22, pr: 2, ref: 3, wet: 0.05, jit: 0.05, first: 1, make: (K, i) => K.fin(nose(K, 0.55, [[0, 0], [0.05, 1], [0.2, 0.6], [0.55, 0]], { flutter: 0.14, rate: 21 + i * 4, tone: 0.85 + 0.05 * i }), { hp: 110, peak: 0.6 }) },
  /** A long pull of air while smelling. */
  sniff: { n: 3, sr: 24000, g: 0.34, pr: 4, ref: 3, wet: 0.05, jit: 0.05, make: (K, i) => { const s = [0.3, 0.55, 0.42][i], x = nose(K, s, i === 2 ? [[0, 0], [0.05, 1], [0.12, 0.05], [0.17, 0.05], [0.23, 1], [0.32, 0.6], [0.42, 0]] : [[0, 0], [s * 0.3, 0.8], [s * 0.8, 1], [s, 0]], { flutter: 0.3, rate: 33, tone: 1.7 }); return K.fin(x, { hp: 250, peak: 0.7 }); } },
  /** Loop under a held charge: a throat like an idling truck. Pitch, filter and level follow the wind-up. */
  rumble: { n: 1, sr: 22050, g: 0.45, loop: true, first: 1, *make(K) { const x = yield* throat(K, { sec: 2.7, L: 0.55, f0: (t) => 46 + 3 * Math.sin(TAU * t * 0.7) + 2 * Math.sin(TAU * t * 1.9), amp: (t) => 0.85 + 0.15 * Math.sin(TAU * t * 1.4), air: 0.22, rough: 0.5, sub: 0.3, tilt: 1500, oq: 0.42 }); const n = K.filt(K.brown(2.7), 'lp', 130); K.add(x, n, 0, (0.5 * K.rms(x)) / K.rms(n)); K.drive(K.norm(x, 1), 1.7); return K.norm(K.loop(K.filt(x, 'hp', 28), 0.4), 0.8); } },
  /** Bull to bull. Short, wet, from very far down. */
  grunt: { n: 4, sr: 24000, g: 0.569, pr: 5, ref: 7, wet: 0.35, echo: 0.1, jit: 0.06, *make(K, i) { const s = 0.42 + 0.1 * (i % 3), hi = 118 + 9 * i; const x = yield* throat(K, { sec: s, L: 0.44, f0: pitchCurve([[0, hi * 0.8], [s * 0.25, hi], [s, hi * 0.55]]), amp: curve([[0, 0], [0.03, 1], [s * 0.45, 0.8], [s, 0]]), air: 0.3, rough: 0.45, sub: 0.4, shape: (t, k) => (k ? 1 : 0.8 + 0.6 * Math.sin((Math.PI * t) / s)), tilt: 2600, oq: 0.5, rasp: [0.16, 2100, 0.7] }); K.filt(x, 'pk', 1100, 0.8, 5); return K.fin(K.drive(K.norm(x, 1), 1.6), { hp: 50, peak: 0.9, r: 0.05 }); } },
  /** Cow in love, or at least available: a long nasal wail that climbs, holds and sags. Carries for a kilometre. */
  cowcall: { n: 3, sr: 24000, g: 0.34, pr: 7, ref: 16, wet: 0.7, echo: 0.55, jit: 0.02, *make(K, i) { const s = [3.0, 2.4, 3.4][i], m = [1, 1.08, 0.94][i]; const x = yield* throat(K, { sec: s, L: 0.27, f0: ((c) => (t) => c(t) * (1 + 0.012 * Math.sin(TAU * 5.2 * t)))(pitchCurve([[0, 190 * m], [0.35, 255 * m], [s * 0.42, 405 * m], [s * 0.62, 392 * m], [s * 0.85, 262 * m], [s, 185 * m]])), amp: curve([[0, 0], [0.25, 0.55], [s * 0.42, 1], [s * 0.65, 0.9], [s * 0.88, 0.4], [s, 0]]), air: 0.12, rough: (t) => 0.1 + 0.2 * Math.max(0, t / s - 0.6), sub: 0.06, shape: (t, k) => (k === 0 ? 0.95 + 0.55 * Math.sin(Math.PI * Math.min(1, t / s)) : 1), tilt: 2400, oq: 0.62 }); K.filt(x, 'nt', 820, 2.2); K.filt(x, 'pk', 1450, 1, 5); return K.fin(x, { hp: 110, peak: 0.85, r: 0.1 }); } },
  /** Knees and optimism. */
  calf: { n: 4, sr: 24000, g: 0.33, pr: 4, ref: 5, wet: 0.2, jit: 0.07, *make(K, i) { const s = [0.42, 0.3, 0.62, 0.36][i], p = [430, 520, 400, 560][i]; const x = yield* throat(K, { sec: s, L: 0.155, f0: (t) => p * (0.86 + 0.3 * Math.sin(Math.PI * Math.min(1, (t / s) * 1.1))) * (1 + 0.045 * Math.sin(TAU * 13 * t)), amp: (t) => Math.min(1, t * 30) * Math.max(0, 1 - (t / s) ** 3) * (0.78 + 0.22 * Math.sin(TAU * 13 * t)), air: 0.12, rough: 0.12, tilt: 3200, oq: 0.6 }); K.filt(x, 'pk', 2100, 1.2, 6); return K.fin(x, { hp: 180, peak: 0.8, r: 0.03 }); } },
  /** Trying to sound big. */
  calfRoar: { n: 2, sr: 24000, g: 0.394, pr: 4, ref: 5, wet: 0.2, jit: 0.05, *make(K, i) { const s = 0.85; const x = yield* throat(K, { sec: s, L: 0.18, f0: pitchCurve([[0, 260], [0.2, 330 + 30 * i], [0.5, 300], [0.55, 640], [0.66, 700], [0.7, 280], [s, 220]]), amp: curve([[0, 0], [0.05, 0.9], [0.5, 1], [0.7, 0.7], [s, 0]]), air: 0.25, rough: 0.35, sub: 0.3, tilt: 3000 }); return K.fin(x, { hp: 150, peak: 0.8, r: 0.05 }); } },

  // ---------- wolves ----------
  howl: { n: 5, sr: 24000, g: 0.133, pr: 7, ref: 20, wet: 0.95, echo: 0.6, jit: 0.02, *make(K, i) {
    const s = [4.6, 3.8, 5.2, 4.2, 3.2][i], p = [1, 1.19, 0.84, 1.33, 0.94][i] * 400, brk = [0.3, 0, 0.42, 0.22, 0][i]; const f = pitchCurve([[0, p * 0.55], [0.35, p * 0.8], [0.8, p], [s * 0.55, p * 1.04], [s * 0.75, p * 0.97], [s, p * 0.6]]);
    const x = yield* throat(K, { sec: s, L: 0.2, shape: (t, k) => (k === 0 ? f(t) / 470 : 1), f0: (t) => f(t) * (brk && t > brk + 0.25 && t < brk + 0.33 ? 1.2 : 1) * (1 + 0.008 * Math.sin(TAU * 4.6 * t) + 0.012 * Math.sin(TAU * 0.6 * t + i)), amp: curve([[0, 0], [0.3, 0.5], [0.9, 1], [s * 0.7, 0.9], [s, 0]]), air: 0.03, rough: 0.02, jitter: 0.003, shimmer: 0.03, tilt: 900, oq: 0.74 }); return K.fin(x, { hp: 160, peak: 0.8, r: 0.15 }); } },
  growl: { n: 3, sr: 24000, g: 0.776, pr: 7, ref: 5, wet: 0.15, jit: 0.05, *make(K, i) { const s = 0.95 + 0.2 * i; const x = yield* throat(K, { sec: s, L: 0.2, f0: (t) => 74 + 12 * Math.sin(TAU * t * 1.3 + i), amp: curve([[0, 0], [0.12, 0.8], [s * 0.6, 1], [s, 0]]), air: 0.55, rough: 0.85, sub: 0.3, tilt: 3600, oq: 0.45, rasp: [0.3, 2700, 0.7] }); return K.fin(K.drive(K.norm(x, 1), 1.8), { hp: 60, peak: 0.85, r: 0.08 }); } },
  bark: { n: 3, sr: 24000, g: 0.657, pr: 6, ref: 6, wet: 0.35, echo: 0.1, jit: 0.07, *make(K, i) { const x = yield* throat(K, { sec: 0.2, L: 0.16, f0: pitchCurve([[0, 330], [0.03, 480 + 40 * i], [0.2, 210]]), amp: curve([[0, 0], [0.008, 1], [0.07, 0.8], [0.2, 0]]), air: 0.45, rough: 0.6, tilt: 4600, oq: 0.45, rasp: [0.3, 3200, 0.8] }); return K.fin(K.drive(K.norm(x, 1), 2), { hp: 130, peak: 0.9 }); } },
  yelp: { n: 3, sr: 24000, g: 0.624, pr: 6, ref: 7, wet: 0.3, echo: 0.15, jit: 0.06, *make(K, i) { const s = 0.34 + 0.16 * i; const x = yield* throat(K, { sec: s, L: 0.12, f0: pitchCurve(i === 2 ? [[0, 700], [0.05, 1350], [0.16, 800], [0.24, 1250], [0.35, 760], [0.42, 1100], [s, 500]] : [[0, 640], [0.05, 1300 + 120 * i], [s, 480]]), amp: curve(i === 2 ? [[0, 0], [0.02, 1], [0.15, 0.2], [0.22, 0.9], [0.34, 0.15], [0.42, 0.7], [s, 0]] : [[0, 0], [0.012, 1], [s * 0.4, 0.8], [s, 0]]), air: 0.1, rough: 0.1, tilt: 3800 }); return K.fin(x, { hp: 300, peak: 0.85 }); } },
  // ---------- bear ----------
  roar: { n: 3, sr: 24000, g: 0.814, pr: 8, ref: 10, wet: 0.45, echo: 0.45, jit: 0.04, *make(K, i) { const s = [1.9, 1.5, 2.3][i]; const x = yield* throat(K, { sec: s, L: 0.33, f0: ((c) => (t) => c(t) * (1 + 0.05 * Math.sin(TAU * 7 * t)))(pitchCurve([[0, 95], [0.15, 148], [s * 0.45, 165 - 8 * i], [s, 72]])), amp: curve([[0, 0], [0.05, 0.9], [s * 0.35, 1], [s * 0.7, 0.7], [s, 0]]), air: 0.75, rough: 0.95, sub: 0.5, shape: (t, k) => (k === 0 ? 1.15 + 0.5 * Math.sin((Math.PI * t) / s) : 1.05), tilt: 4200, oq: 0.42, bw: 1.2, rasp: [0.42, 2300, 0.6] }); K.filt(x, 'pk', 900, 0.8, 4); return K.fin(K.drive(K.norm(x, 1), 2.4), { hp: 50, peak: 0.95, r: 0.1 }); } },
  huff: { n: 3, sr: 24000, g: 0.474, pr: 5, ref: 6, wet: 0.15, jit: 0.08, make: (K, i) => { const x = nose(K, 0.62, [[0, 0], [0.02, 1], [0.12, 0.5], [0.2, 0.06], [0.27, 0.06], [0.3, 0.9], [0.45, 0.4], [0.62, 0]], { flutter: 0.2, rate: 30, tone: 0.75 + 0.07 * i }); const pop = K.buf(0.62); for (const t of [0.21, 0.24, 0.5]) K.ring(pop, t + 0.02 * K.r(), [[780, 0.03, 1], [1650, 0.02, 0.6]], 0.5); return K.fin(K.add(x, pop), { hp: 80, peak: 0.85 }); } },
  honk: { n: 4, sr: 32000, g: 0.384, pr: 8, ref: 11, wet: 0.35, echo: 0.3, jit: 0.02, make: honk }, hiss: { n: 2, sr: 32000, g: 0.286, pr: 5, ref: 6, wet: 0.1, jit: 0.05, make: hiss },
};
