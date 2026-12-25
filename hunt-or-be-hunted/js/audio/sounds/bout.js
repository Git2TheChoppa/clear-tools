// Two bulls and what comes off them, and what it sounds like when a cow gives you something back. Kept apart from the everyday noises: nobody needs these until somebody is asked for a fight, and then all at once.
import { TAU, clamp, curve, decay, pitchCurve } from '../dsp.js';
import { throat } from '../vox.js';
import { parts } from './impact.js';
const { bubbles, creak, horn, snap } = parts;

/** Antler giving way: a handful of cracks inside a hundredth of a second, then splinters. No note in it moves, because bone does not. */
function bone(K, x, at, f, g = 1, n = 4) {
  for (let k = 0; k < n; k++) { const q = at + (k ? 0.0022 * k + 0.004 * K.r() : 0), v = g * (k ? K.rand(0.35, 0.8) : 1); K.puff(x, q, 0.008, 'hp', 2300, 0.7, 2.4 * v, 0.0001); K.puff(x, q, 0.016, 'bp', f * 1.9, 0.8, 1.8 * v, 0.0001); K.ring(x, q, horn(f * K.rand(0.92, 1.1)), 0.6 * v, 0.0001); }
  K.grains(x, at + 0.004, 0.09, 26, { f: [f, f * 5], t60: [0.002, 0.01], g: 0.6 * g, shape: 1.8, fade: 1 });
}
/** A big hollow log, hit once. The part of a blow that small loudspeakers can still play. */
const knock = (K, x, at, t, g, k = 1) => K.ring(x, at, [[138 * t, 0.25 * k, 0.7], [212 * t, 0.23 * k, 0.9], [327 * t, 0.2 * k, 1.1], [498 * t, 0.15 * k, 1], [742 * t, 0.1 * k, 0.8]], g, 0.0005);
/** What it does to your chest. */
const chest = (K, x, at, f, t60, g) => { K.sine(x, at, t60 * 1.6, pitchCurve([[0, f * 2.4], [0.03, f * 1.25], [t60 * 1.6, f * 0.8]]), decay(t60, g, 0.001), [[2, 0.4], [3, 0.2]]); K.puff(x, at, t60 * 0.45, 'bp', 300, 1, 3 * g, 0.001); };

/** He is one point poorer. Two. All of them. */
function* point(K, i) {
  const s = [0.8, 1, 1.5][i], x = K.buf(s), t = [1, 0.9, 0.8][i];
  bone(K, x, 0, 980 * t, 1, 4 + i); if (i) bone(K, x, 0.038, 790 * t, 0.8, 4); if (i > 1) bone(K, x, 0.085, 640 * t, 0.7, 5); yield;
  knock(K, x, 0, t, 0.95 + 0.1 * i, 1 + 0.25 * i); if (i) knock(K, x, 0.038, t * 0.86, 0.6, 1.2); chest(K, x, 0, 62 * t, [0.3, 0.38, 0.6][i], 0.62 + 0.14 * i); yield; K.puff(x, 0.001, 0.15 + 0.05 * i, 'bp', 480, 0.9, 3.4 + 0.6 * i, 0.0006); K.puff(x, 0.002, 0.09 + 0.04 * i, 'bp', 1050, 0.9, 2 + 0.4 * i, 0.0006); K.drive(K.norm(x, 1), 3.4 + 0.8 * i); yield;
  K.grains(x, 0.05, s * 0.5, 16 + 8 * i, { f: [900, 4200], t60: [0.004, 0.02], g: 0.2, shape: 1.3, fade: 0.8 }); return K.fin(x, { hp: 34, peak: 0.96, a: 0, r: 0.1 });
}
/** One of yours. You are inside the head it comes off: no air in between, so all of it is low, long and far too close. */
function* gore(K) {
  const s = 1, x = K.buf(s); creak(K, x, 0, 0.09, (t) => 130 + 900 * t, [[410, 4, 1], [860, 4, 0.7]], [[0, 0.6], [0.06, 1], [0.09, 0]], 1.4); bone(K, x, 0.045, 470, 1.1, 6); bone(K, x, 0.1, 380, 0.8, 5); yield;
  K.ring(x, 0.045, [[118, 0.34, 0.8], [187, 0.3, 1], [291, 0.24, 0.9], [402, 0.16, 0.6], [655, 0.1, 0.4]], 0.9, 0.0008); chest(K, x, 0.045, 54, 0.34, 0.8); K.grains(x, 0.05, 0.22, 90, { f: [300, 2400], t60: [0.003, 0.014], g: 0.8, shape: 1.3, power: 2, fade: 0.7 }); yield;
  K.drive(K.norm(x, 1), 3.2); K.filt(x, 'lp', 3600, 0.7); K.filt(x, 'pk', 420, 0.9, 3); return K.fin(x, { hp: 38, peak: 0.95, a: 0.0002, r: 0.08 });
}
/** Points of antler finding the ground, in their own time. The last one had further to go. */
const tinks = (K) => { const s = 1.5, x = K.buf(s); for (const [q, f, g] of [[0, 1720, 1], [0.2, 2050, 0.85], [0.68, 1530, 0.9]]) for (const [b, k] of [[0, 1], [0.105, 0.4], [0.165, 0.2], [0.2, 0.1]]) { K.ring(x, q + b, [[f, 0.11, 1], [f * 1.66, 0.08, 0.7], [f * 2.71, 0.05, 0.45], [f * 4.2, 0.03, 0.25]], g * k, 0.0002); K.puff(x, q + b, 0.008, 'bp', 3600, 0.8, 0.7 * g * k, 0.0001); K.ring(x, q + b, [[430, 0.04, 1]], 0.3 * g * k, 0.0004); } return K.fin(x, { hp: 250, peak: 0.85, a: 0.0001, r: 0.05 }); };

/** The whole bull leaves. Loudest thing in the valley: it has the longest body and the most of it where a telephone can hear it. */
function* wham(K) {
  const s = 2.4, x = K.buf(s); K.sine(x, 0, 1.6, pitchCurve([[0, 250], [0.04, 118], [0.2, 66], [1.6, 40]]), decay(1.05, 0.9, 0.001), [[2, 0.55], [3, 0.32], [4, 0.18]]); yield;
  K.puff(x, 0, 0.55, 'lp', 760, 0.9, 1.6, 0.0008); K.puff(x, 0.002, 0.6, 'bp', 290, 1.3, 4.2, 0.001); K.puff(x, 0.004, 0.55, 'bp', 520, 1.2, 4.6, 0.001); yield; K.puff(x, 0.006, 0.42, 'bp', 900, 1, 3.4, 0.001); K.puff(x, 0.03, 0.34, 'bp', 420, 1, 3.6, 0.002); knock(K, x, 0, 0.8, 0.9, 1.6); yield; K.drive(K.norm(x, 1), 4.6); yield;
  const top = K.buf(0.3); bone(K, top, 0, 640, 1, 6); bone(K, top, 0.03, 820, 0.6, 4); K.puff(top, 0, 0.09, 'bp', 1500, 0.7, 2.8, 0.0002); K.puff(top, 0, 0.05, 'bp', 3200, 0.7, 2.2, 0.0001); K.drive(K.norm(top, 1), 2.2); K.add(x, top, 0, 0.62); yield;
  K.whoosh(x, 0.05, 1.7, [[0, 260], [0.22, 1700], [0.7, 900], [1.7, 240]], [[0, 0], [0.12, 1], [0.4, 0.55], [1.7, 0]], 0.9, 0.5); yield; K.grains(x, 0.35, 1.5, 90, { f: [350, 3200], t60: [0.004, 0.018], g: 0.32, shape: 1.2, power: 2, fade: 0.9 }); return K.fin(x, { hp: 30, peak: 0.98, a: 0, r: 0.35 });
}
/** Seven hundred kilos of objection, turning over once a second. The throat faces you, then it does not. */
function* bawl(K) {
  const s = 3.6, f = pitchCurve([[0, 150], [0.1, 330], [0.35, 352], [1.2, 262], [2.4, 160], [s, 92]]), turn = (t) => 0.5 + 0.5 * Math.cos(TAU * (0.95 * t + 0.09 * t * t) - 0.5), a = curve([[0, 0], [0.05, 0.8], [0.25, 1], [1, 0.72], [2, 0.45], [3, 0.28], [s, 0]]);
  const x = yield* throat(K, { sec: s, L: 0.33, f0: (t) => f(t) * (1 + 0.02 * Math.sin(TAU * 5.5 * t)), amp: (t) => a(t) * (0.55 + 0.45 * turn(t)), air: 0.14, rough: (t) => 0.34 + 0.12 * Math.sin(TAU * 0.7 * t), sub: 0.25, shape: (t, k) => (k === 0 ? 1.35 + 0.3 * turn(t) : k === 1 ? 1.12 : 1), tilt: 4200, oq: 0.48, bw: 0.9, rasp: [0.16, 2400, 0.7] });
  K.filt(x, 'pk', 780, 0.9, 5); K.filt(x, 'pk', 1500, 0.9, 5); K.norm(x, 1); K.drive(x, 2); return K.fin(x, { hp: 95, peak: 0.92, a: 0.002, r: 0.2 });
}
/** In. He has been leaning on you with his mouth shut, so it all happens at once, and it squeaks. */
function* gasp(K, i) {
  const s = 0.52, x = K.buf(s), t = [1, 0.92][i], f = pitchCurve([[0, 230 * t], [0.12, 390 * t], [0.34, 470 * t], [s, 420 * t]]); K.whoosh(x, 0, s, [[0, 620 * t], [0.1, 1150 * t], [0.4, 1750 * t], [s, 1500]], [[0, 0], [0.02, 1], [0.3, 0.85], [0.42, 0.5], [s, 0]], 1.5, 2.6); K.whoosh(x, 0, s, [[0, 1700], [0.12, 2700 * t], [s, 3300]], [[0, 0], [0.025, 0.9], [0.3, 0.7], [s, 0]], 1.1, 1.1);
  const v = yield* throat(K, { sec: s, L: 0.24, f0: (q) => f(q) * (1 + 0.05 * Math.sin(TAU * 34 * q)), amp: curve([[0, 0], [0.02, 0.7], [0.26, 0.9], [0.42, 0.4], [s, 0]]), air: 0.9, rough: 0.7, sub: 0.35, shape: (q, k) => 1 + (k ? 0.12 : 0.35) * clamp(q / 0.3), tilt: 4200, oq: 0.6 }); K.add(x, K.norm(v, 1), 0, 0.75); K.filt(x, 'pk', 1250 * t, 0.8, 4); K.drive(K.norm(x, 1), 1.9); return K.fin(x, { hp: 220, peak: 0.92, a: 0.001, r: 0.04 });
}
/** His hoof goes down: one drum with a trench in it. Played higher for every stroke, so the middle of it has to be a note. */
const dig = (K) => { const s = 0.95, x = K.buf(s), f = 74; K.sine(x, 0, s, (t) => f * (1 + 0.6 * Math.exp(-t * 32)), decay(0.62, 0.8, 0.0012), [[2, 0.32]]); K.ring(x, 0, [[f * 1.59, 0.4, 0.7], [f * 2.14, 0.34, 0.8], [f * 2.65, 0.28, 0.7], [f * 3.5, 0.22, 0.75], [f * 4.9, 0.15, 0.7], [f * 6.6, 0.1, 0.55], [f * 9.1, 0.06, 0.4]], 1, 0.0007); K.puff(x, 0, 0.14, 'bp', 420, 0.8, 4, 0.0007); K.puff(x, 0, 0.03, 'bp', 1500, 0.7, 2, 0.0003); K.drive(K.norm(x, 1), 2.3); K.whoosh(x, 0.012, 0.3, [[0, 1100], [0.3, 520]], [[0, 0], [0.03, 1], [0.12, 0.5], [0.3, 0]], 0.8, 0.5); K.grains(x, 0.02, 0.3, 60, { f: [700, 4200], g: 0.35, shape: 1.3, power: 2, fade: 0.8 }); return K.fin(x, { hp: 32, peak: 0.95, a: 0.0002, r: 0.12 }); };
/** Eleven points of antler going through a meadow, roots included. Whoever plays it lets go when he stands still. */
function* plough(K) {
  const s = 2.6, x = K.buf(s), n = K.pink(s); K.sweep(n, 'bp', (t) => 520 - 90 * t + 90 * Math.sin(TAU * 1.7 * t), 0.7); yield; for (let j = 0, v = 1; j < n.length; j++) { if (j % 700 === 0) v = K.rand(0.45, 1); n[j] *= v * (0.8 + 0.2 * Math.sin((TAU * 43 * j) / K.sr)); } K.filt(n, 'lp', 2600); K.norm(n, 1); K.add(x, n, 0, 1.1); yield;
  creak(K, x, 0, s, (t) => 74 - 16 * t + 20 * Math.sin(TAU * 0.9 * t), [[330, 4, 1], [610, 5, 0.8], [1180, 5, 0.5]], [[0, 0.7], [0.3, 1], [s, 0.6]], 0.5); yield; K.grains(x, 0, s, 460, { f: [500, 4600], t60: [0.002, 0.011], g: 0.5, shape: 1, power: 2 }); for (let k = 0; k < 9; k++) snap(K, x, 0.08 + 0.27 * k + 0.12 * K.r(), K.rand(210, 430), K.rand(0.25, 0.6)); yield; K.drive(K.norm(x, 1), 1.9); K.env(x, [[0, 0.8], [0.12, 1], [1.4, 0.85], [s, 0.4]]); return K.fin(x, { hp: 70, peak: 0.9, a: 0.004, r: 0.2 });
}
/** Seven hundred kilos going past your ear: the push of it, hide, and two metres of antler combing the air. */
function* pass(K) {
  const s = 1.1, x = K.buf(s), a = [[0, 0], [0.1, 0.8], [0.17, 1], [0.32, 0.6], [0.6, 0.2], [s, 0]]; K.whoosh(x, 0, s, [[0, 210], [0.16, 560], [0.45, 240], [s, 130]], a, 0.9, 3); yield; K.whoosh(x, 0, 0.8, [[0, 700], [0.16, 2100], [0.4, 900], [0.8, 420]], [[0, 0], [0.09, 0.7], [0.16, 1], [0.3, 0.4], [0.8, 0]], 1.2, 1.7); yield;
  for (const [f, q] of [[760, 0.02], [1130, 0.05], [1480, 0]]) K.whoosh(x, q, 0.42, [[0, f * 0.7], [0.13, f * 1.15], [0.42, f * 0.6]], [[0, 0], [0.12, 1], [0.2, 0.5], [0.42, 0]], 9, 1.1); yield; for (let k = 0; k < 9; k++) K.puff(x, 0.05 + 0.035 * k, 0.03, 'bp', 380 + 60 * (k & 1), 0.9, 0.9 * Math.sin((Math.PI * (k + 1)) / 10), 0.004); K.sine(x, 0.06, 0.5, pitchCurve([[0, 130], [0.1, 92], [0.5, 60]]), curve([[0, 0], [0.09, 0.7], [0.5, 0]])); K.drive(K.norm(x, 1), 1.7); return K.fin(x, { hp: 55, peak: 0.92, a: 0.003, r: 0.15 });
}
/** Take 0: antlers leaving the ground the way a cork leaves a bottle, and then the ground coming down again. Take 1: a hoof against a wet bull. Nothing about it is a blow. */
function cork(K, i) {
  if (i) { const x = K.buf(0.7), n = K.noise(0.22); K.puff(x, 0, 0.07, 'lp', 700, 1, 2.2, 0.004); K.sweep(n, 'bp', [[0, 380], [0.12, 900], [0.22, 1700]], 3); K.env(n, [[0, 0], [0.05, 0.6], [0.17, 1], [0.2, 0.1], [0.22, 0]]); K.add(x, n, 0.03, 1.5); K.sine(x, 0.2, 0.16, pitchCurve([[0, 210], [0.07, 430], [0.16, 760]]), curve([[0, 0], [0.012, 1], [0.08, 0.5], [0.16, 0]]), [[2, 0.25]]); bubbles(K, x, 0.05, 0.42, 12, 260, 1300, 0.3); return K.fin(x, { hp: 90, peak: 0.88, a: 0.001, r: 0.08 }); }
  const x = K.buf(1.1); K.sine(x, 0, 0.11, pitchCurve([[0, 210], [0.045, 560], [0.11, 1150]]), decay(0.12, 1, 0.001), [[2, 0.35]]); K.puff(x, 0, 0.03, 'bp', 1500, 0.7, 2.2, 0.0002); K.ring(x, 0.002, [[188, 0.22, 0.8], [342, 0.16, 0.6], [610, 0.1, 0.4]], 0.7, 0.0005); K.drive(K.norm(x, 1), 1.6); for (let k = 0; k < 7; k++) { const q = 0.16 + 0.09 * k + 0.07 * K.r(), g = 0.7 * 0.78 ** k; K.puff(x, q, 0.07, 'bp', K.rand(260, 620), 0.9, 2 * g, 0.002); K.sine(x, q, 0.09, pitchCurve([[0, 170], [0.09, 80]]), decay(0.07, 0.5 * g, 0.002)); } K.grains(x, 0.1, 0.9, 200, { f: [600, 4600], g: 0.4, shape: 1.1, power: 2, fade: 0.9 }); return K.fin(x, { hp: 60, peak: 0.9, a: 0.0002, r: 0.1 });
}

/** A man, given back. Take 0: your nose, which gives a little. Take 1: both of her hind hooves, which do not. Both are a G, because from the second time on this is a tune. */
function pock(K, i) {
  const x = K.buf(0.6), f = 392; for (const [at, g] of i ? [[0, 1], [0.019, 0.8]] : [[0, 1]]) { K.ring(x, at, [[f, 0.3, 1], [f * 2.76, 0.09, 0.55], [f * 5.4, 0.035, 0.3]], g, 0.0004); K.puff(x, at, 0.012, 'bp', i ? 2300 : 1500, 0.8, 1.7 * g, 0.0002); K.puff(x, at, 0.05, 'bp', 540, 0.9, 1.3 * g, 0.0006); }
  if (i) K.ring(x, 0, [[176, 0.12, 0.9], [262, 0.1, 0.7]], 0.8, 0.0005); else K.sine(x, 0, 0.32, pitchCurve([[0, f * 0.6], [0.05, f * 1.06], [0.1, f], [0.32, f]]), decay(0.3, 0.6, 0.003), [[2, 0.25]]); K.sine(x, 0, 0.18, pitchCurve([[0, 250], [0.03, 125], [0.18, 80]]), decay(0.17, 0.9, 0.001)); K.drive(K.norm(x, 1), 1.7); return K.fin(x, { hp: 60, peak: 0.92, a: 0, r: 0.08 });
}
/** A slide whistle that never runs out of breath. Whoever plays it moves the slide. */
const fall = (K) => { const s = 1.2, x = K.buf(s), f = 785, n = K.loop(K.filt(K.noise(s + 0.3), 'bp', f * 2, 2.5), 0.3); K.sine(x, 0, s, f, (t) => 0.8 + 0.09 * Math.sin((TAU * 6 * t) / s), [[2, 0.12], [3, 0.2], [5, 0.05]]); K.add(x, K.norm(n, 0.16), 0, 1); return K.norm(x, 0.7); };
/** Nobody took him. He goes down a nose from top to bottom, squeaking. The ground is not in here: it comes when it comes. */
const droop = (K) => { const s = 0.5, x = K.buf(s); K.puff(x, 0, 0.07, 'bp', 640, 0.9, 2.4, 0.0008); K.puff(x, 0, 0.02, 'bp', 2200, 0.8, 1.1, 0.0003); K.ring(x, 0, [[196, 0.14, 0.8], [343, 0.09, 0.6]], 0.8, 0.0006); K.sine(x, 0.05, 0.36, pitchCurve([[0, 1240], [0.1, 960], [0.24, 700], [0.36, 420]]), (t) => 0.5 * (0.55 + 0.45 * Math.sin(TAU * (38 - 36 * t) * t)) * Math.min(1, t * 40) * Math.min(1, (0.36 - t) * 16), [[2, 0.5], [3, 0.35], [4, 0.2]]); K.whoosh(x, 0.04, 0.4, [[0, 2100], [0.4, 640]], [[0, 0], [0.05, 0.7], [0.3, 0.5], [0.4, 0]], 2, 0.8); return K.fin(x, { hp: 90, peak: 0.9, a: 0.0004, r: 0.05 }); };

export default {
  point: { n: 3, sr: 32000, g: 1.25, pr: 10, ref: 12, pick: true, wet: 0.5, echo: 0.5, late: 1, make: point }, gore: { n: 1, sr: 32000, g: 0.85, pr: 10, ref: 6, wet: 0.06, jit: 0.03, late: 1, make: gore }, tinks: { n: 1, sr: 32000, g: 0.5, pr: 7, ref: 9, wet: 0.45, echo: 0.2, jit: 0.02, late: 1, make: tinks },
  wham: { n: 1, sr: 32000, g: 1.6, pr: 11, ref: 14, wet: 0.7, echo: 0.6, late: 1, make: wham }, bawl: { n: 1, sr: 24000, g: 0.55, pr: 9, ref: 6, wet: 0.7, echo: 0.6, late: 1, make: bawl },
  gasp: { n: 2, sr: 24000, g: 0.29, pr: 9, ref: 7, wet: 0.12, jit: 0.03, late: 1, make: gasp }, dig: { n: 1, sr: 32000, g: 0.75, pr: 9, ref: 13, wet: 0.3, echo: 0.2, late: 1, make: dig }, plough: { n: 1, sr: 24000, g: 0.45, pr: 7, ref: 7, wet: 0.2, jit: 0.04, late: 1, make: plough },
  pock: { n: 2, sr: 32000, g: 0.95, pr: 9, ref: 12, pick: true, wet: 0.35, echo: 0.2, late: 1, make: pock }, fall: { n: 1, sr: 24000, g: 0.2, loop: true, late: 1, make: fall }, droop: { n: 1, sr: 32000, g: 0.6, pr: 8, ref: 6, wet: 0.1, late: 1, make: droop },
  pass: { n: 1, sr: 32000, g: 0.6, pr: 9, ref: 6, wet: 0.08, jit: 0.03, late: 1, make: pass }, cork: { n: 2, sr: 32000, g: 0.5, pr: 8, ref: 8, pick: true, wet: 0.25, echo: 0.1, late: 1, make: cork },
};
