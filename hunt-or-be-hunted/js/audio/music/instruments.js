// The band. Every instrument is a function from a note number to samples; the player (band.js) stretches each recording a semitone or two.
import { TAU, hz, decay, curve, pitchCurve, clamp } from '../dsp.js';
import { throat } from '../vox.js';
import { speech, person } from '../speech.js';
import { parts } from '../sounds/impact.js';

const span = (a, b, step) => { const out = []; for (let m = a; m <= b; m += step) out.push(m); return out; };
/** Wooden boxes: [Hz, Q, dB] per resonance. */
const body = (K, x, list) => { for (const [f, q, g] of list) K.filt(x, 'pk', f, q, g); return x; };
const pickNoise = (K, x, f, g, t = 0.006) => K.puff(x, 0, t, 'bp', f, 0.8, g, 0.0002);

// ---------- plucked ----------
/** Banjo: a string tied to a drum. Loud at once, gone at once, and all of it between 400 and 3000 Hz. */
function banjo(K, m, i) {
  const f = hz(m), t60 = clamp(1.25 - (m - 50) * 0.026, 0.42, 1.25), sec = Math.min(1.25, t60 * 0.95), x = K.pluck({ f, sec, t60, damp: 0.16, pos: 0.085 + 0.012 * i, bright: 0.93, snap: 0.25 }); K.norm(x, 1);
  body(K, x, [[430, 1.3, 5], [880, 1.2, 6], [1750, 1, 4], [3300, 1.2, 4]]); K.filt(x, 'hp', 190); K.norm(x, 1);
  K.sine(x, 0, 0.09, pitchCurve([[0, 390], [0.09, 330]]), decay(0.06, 0.34, 0.001)); K.ring(x, 0, [[640, 0.05, 0.22], [1130, 0.035, 0.16]], 1, 0.0004); pickNoise(K, x, 4300, 0.5, 0.005); return K.fin(K.drive(K.norm(x, 1), 1.5), { hp: 120, peak: 0.9, a: 0.0001, r: 0.08 });
}
/** Steel strings, bare fingers. */
function guitar(K, m, i) { const f = hz(m), t60 = clamp(4.4 - (m - 40) * 0.075, 1.3, 4.4), x = K.pluck({ f, sec: Math.min(3, t60 * 0.8), t60, damp: 0.34, pos: 0.17 + 0.03 * i, bright: 0.62, snap: 0.15 }); K.norm(x, 1); body(K, x, [[104, 3, 5], [208, 3, 4], [390, 1.5, 2], [2700, 1, 3]]); K.filt(x, 'hs', 5200, 0.7, -4); pickNoise(K, x, 1900, 0.12, 0.012); return K.fin(x, { hp: 62, peak: 0.85, a: 0.0003, r: 0.25 }); }
/** Two strings per note, never quite agreeing. */
function mandolin(K, m, i) { const f = hz(m), t60 = clamp(1.5 - (m - 55) * 0.03, 0.45, 1.5), sec = Math.min(1.3, t60 * 0.9), o = { sec, t60, damp: 0.3, pos: 0.1, bright: 0.85 }; const x = K.pluck({ ...o, f: f * 1.0014 }); K.add(x, K.pluck({ ...o, f: f * 0.9988, pos: 0.12 }), 0.0015 + 0.0008 * i); K.norm(x, 1); body(K, x, [[290, 2, 4], [520, 1.6, 4], [1250, 1.2, 3], [3100, 1, 3]]); pickNoise(K, x, 3200, 0.35); return K.fin(x, { hp: 160, peak: 0.85, a: 0.0002, r: 0.1 }); }
/** The off-beat: a whole chord, strangled. */
function chop(K, m, i) { const x = K.buf(0.22); for (const [k, st] of [0, 7, 11, 16].map((s, j) => [j, s])) K.add(x, K.pluck({ f: hz(m + (st === 11 ? 12 : st)), sec: 0.2, t60: 0.11, damp: 0.5, pos: 0.12, bright: 0.9 }), k * 0.0022, 0.7); K.puff(x, 0, 0.03, 'bp', 2300 + 200 * i, 0.7, 0.9, 0.0004); body(K, x, [[420, 1.4, 5], [1300, 1, 3]]); return K.fin(x, { hp: 190, peak: 0.9, a: 0.0002, r: 0.03 }); }
/** Strummed all six, top to bottom. */
function strum(K, m, i) { const sec = 1.7, x = K.buf(sec); [0, 7, 12, 16, 19, 24].forEach((st, j) => K.add(x, K.pluck({ f: hz(m + st), sec: sec - 0.1, t60: 2.2 - 0.18 * j, damp: 0.4, pos: 0.16, bright: 0.7 }), j * (i ? 0.007 : 0.011), 0.5)); body(K, x, [[110, 3, 4], [215, 3, 3], [2800, 1, 3]]); pickNoise(K, x, 2800, 0.25, 0.02); return K.fin(x, { hp: 75, peak: 0.88, a: 0.0003, r: 0.25 }); }
/** Doghouse bass. */
function bass(K, m, i) { const f = hz(m), x = K.pluck({ f, sec: 1.25, t60: 1.35, damp: 0.62, pos: 0.24, bright: 0.42, snap: 0.3 }); K.norm(x, 1); K.sine(x, 0, 1.1, f, decay(1, 0.55, 0.004)); K.puff(x, 0, 0.05, 'bp', 240 + 30 * i, 1, 0.8, 0.001); pickNoise(K, x, 1100, 0.28, 0.02); body(K, x, [[98, 1.6, 3], [196, 1.6, 3], [700, 1, 4]]); return K.fin(K.drive(K.norm(x, 1), 1.9), { hp: 34, peak: 0.88, a: 0.0006, r: 0.15 }); }
/** Tiptoes. */
function pizz(K, m) { const f = hz(m), x = K.pluck({ f, sec: 0.6, t60: 0.42, damp: 0.6, pos: 0.3, bright: 0.45, snap: 0.3 }); K.norm(x, 1); body(K, x, [[280, 2, 4], [470, 2, 4], [1100, 1, 2]]); K.puff(x, 0, 0.03, 'bp', 600, 0.9, 0.4, 0.0008); return K.fin(x, { hp: 70, peak: 0.85, a: 0.0004, r: 0.06 }); }

// ---------- bowed and blown ----------
/** Horsehair on a small maple box: sawtooth, body, vibrato that arrives late. */
function fiddle(K, m, i) {
  const f = hz(m), sec = 2, x = K.buf(sec), n = K.noise(sec); const p = (t) => f * (1 - 0.03 * Math.exp(-t * 26)) * (1 + 0.0065 * Math.min(1, Math.max(0, t - 0.12) * 5) * Math.sin(TAU * 5.8 * t + i)); K.saw(x, 0, sec, p, curve([[0, 0], [0.035, 0.85], [0.12, 1], [1.6, 0.92], [sec, 0]]), 0, 0); K.filt(n, 'bp', 2600, 0.6); K.env(n, [[0, 0], [0.02, 0.3], [0.08, 0.06], [1.7, 0.05], [sec, 0]]); K.add(x, n);
  body(K, x, [[285, 3, 5], [460, 3, 5], [555, 4, 3], [900, 2, -3], [1250, 2, 3], [2500, 1.4, 5], [3300, 2, 3]]); K.filt(x, 'lp', 6800); K.filt(x, 'hs', 4200, 0.7, -5); return K.fin(x, { hp: 170, peak: 0.8, a: 0.004, r: 0.1 });
}
/** Ten free reeds and one tired man. */
function harmonica(K, m, i) { const f = hz(m), sec = 2.6, x = K.buf(sec), n = K.noise(sec); const p = (t) => f * (1 - 0.028 * Math.exp(-t * 9)) * (1 + 0.004 * Math.sin(TAU * 5.1 * t)); const a = (t) => Math.min(1, t * 14) * (t > sec - 0.35 ? (sec - t) / 0.35 : 1) * (0.84 + 0.16 * Math.sin(TAU * 5.1 * t + 0.8 + i) * Math.min(1, t * 1.6)); K.saw(x, 0, sec, p, a, 0.28, 0); K.saw(x, 0, sec, (t) => p(t) * 1.003, (t) => 0.5 * a(t), 0.4, 0.3); K.filt(n, 'bp', 1900, 0.7); K.env(n, (t) => 0.045 * a(t)); K.add(x, n); body(K, x, [[640, 1.6, -3], [1450, 1.6, 6], [2500, 1.8, 5]]); K.filt(x, 'lp', 5200); return K.fin(x, { hp: 220, peak: 0.75, a: 0.004, r: 0.1 }); }
/** Trombones and a tuba. Louder = brighter, which is the whole trick of brass. */
const blow = (sec, env, open) => (K, m, i) => { const f = hz(m), x = K.buf(sec), a = curve(env); for (const [d, g] of [[1, 1], [1.004, 0.7], [0.9965, 0.7]]) K.saw(x, 0, sec, (t) => f * d * (1 - 0.035 * Math.exp(-t * 30)) * (1 + 0.003 * Math.sin(TAU * 5 * t + d * 90 + i)), (t) => g * a(t), 0); K.sweep(x, 'lp', (t) => 170 + f * 1.5 + open * a(t) ** 1.7, 0.85); const n = K.noise(sec); K.filt(n, 'bp', 900, 0.7); K.env(n, (t) => 0.06 * a(t)); K.add(x, n); body(K, x, [[480, 1.2, 4], [1150, 1.2, 3]]); K.drive(K.norm(x, 1), 1.6); return K.fin(x, { hp: 32, peak: 0.88, a: 0.003, r: 0.06 }); };
const brass = blow(2.4, [[0, 0], [0.05, 1], [0.25, 0.62], [1.5, 0.85], [2.0, 0.6], [2.4, 0]], 2100), stab = blow(0.55, [[0, 0], [0.025, 1], [0.16, 0.7], [0.3, 0.3], [0.55, 0]], 2700);
/** The slide of disappointment. */
const slide = (K, m) => { const f = hz(m), sec = 1.7, x = K.buf(sec), p = pitchCurve([[0, f], [0.35, f], [1.15, f * 0.72], [sec, f * 0.62]]); K.saw(x, 0, sec, (t) => p(t) * (1 + 0.022 * Math.min(1, t) * Math.sin(TAU * 5.6 * t)), curve([[0, 0], [0.05, 1], [0.8, 0.8], [sec, 0]]), 0); K.sweep(x, 'lp', [[0, 1900], [0.4, 1300], [sec, 420]], 1); body(K, x, [[520, 1.4, 5], [1300, 1.4, 4]]); return K.fin(K.drive(K.norm(x, 1), 1.5), { hp: 60, peak: 0.85, a: 0.004, r: 0.1 }); };
/** Long low strings for night. Loops. */
function* drone(K, m, i) { const f = hz(m), sec = 8.8, x = K.buf(sec), w = (k, p) => (t) => 0.62 + 0.38 * Math.sin((TAU * k * t) / 8 + p); for (const [r, g, k, p] of [[1, 1, 1, 0], [1.4983, 0.62, 2, 1.2], [2.003, 0.4, 3, 2.6], [0.9985, 0.7, 2, 4], [2.9966, 0.16, 5, 0.6]]) { const l = w(k, p); K.saw(x, 0, sec, (t) => f * r * (1 + 0.0022 * Math.sin((TAU * (3 + k) * t) / 8 + p)), (t) => g * l(t), 0); yield; } const n = K.noise(sec); K.filt(n, 'bp', 1300, 0.6); K.env(n, (t) => 0.05 * w(3, 1)(t)); K.add(x, n); yield; K.sweep(x, 'lp', (t) => 430 + 320 * Math.sin((TAU * t) / 8 + i) + 160 * Math.sin((TAU * 3 * t) / 8), 0.9); body(K, x, [[210, 1.4, 4], [340, 2, 3]]); return K.norm(K.loop(K.filt(x, 'hp', 30), 0.8), 0.75); }
/** Something in the trees holding one very thin note. */
function* thin(K, m) { const f = hz(m), sec = 7.6, x = K.buf(sec); for (const [r, g, k] of [[1, 0.8, 2], [1.0035, 0.6, 3], [2.76, 0.2, 5], [1.498, 0.3, 1]]) { yield; K.sine(x, 0, sec, (t) => f * r * (1 + 0.0025 * Math.sin((TAU * (k + 4) * t) / 7)), (t) => g * (0.5 + 0.5 * Math.sin((TAU * k * t) / 7 + r * 9)) ** 1.5, [[2, 0.1]]); } const n = K.noise(sec); K.filt(n, 'bp', f * 2, 9); K.env(n, (t) => 0.25 * (0.5 + 0.5 * Math.sin((TAU * 3 * t) / 7))); K.add(x, n); return K.norm(K.loop(K.filt(x, 'hp', 300), 0.6), 0.6); }

// ---------- keys ----------
/** An upright that has lived in a bar. Three strings per note, one of them drinking. */
function piano(K, m, i) {
  const f = hz(m), t = clamp(3.6 - (m - 36) * 0.055, 0.7, 3.6), sec = Math.min(2.4, t * 0.85), x = K.buf(sec), B = 0.00035 * Math.pow(2, (m - 48) / 12), modes = []; const cents = i ? 7 : 5.5;
  for (let n = 1; n <= 14; n++) { const p = n * f * Math.sqrt(1 + B * n * n); if (p > K.sr * 0.42) break; const g = (Math.abs(Math.sin(Math.PI * n * 0.13)) + 0.12) / Math.pow(n, 0.95), d = t / (1 + 0.32 * (n - 1)); modes.push([p * Math.pow(2, cents / 1200), d, g * 0.62], [p * Math.pow(2, -cents / 1200), d * 0.8, g * 0.55]); }
  K.ring(x, 0, modes, 0.8, 0.0012); K.puff(x, 0, 0.045, 'bp', 420, 0.8, 0.5, 0.0008); K.puff(x, 0, 0.014, 'bp', 2400, 0.8, 0.28, 0.0004); body(K, x, [[170, 1.4, 2], [900, 0.8, 2]]); return K.fin(x, { hp: 48, peak: 0.86, a: 0.0006, r: 0.12 });
}
/** Electric piano: for apologies and for moose. */
function epiano(K, m, i) { const f = hz(m), t = clamp(3.4 - (m - 40) * 0.04, 1.2, 3.4), sec = Math.min(2.6, t), x = K.buf(sec), sr = K.sr; let p = 0; const kd = Math.pow(0.001, 1 / (t * sr)), ki = Math.pow(0.001, 1 / (0.9 * sr)); let a = 1, I = 1.5 + 0.2 * i; for (let j = 0; j < x.length; j++) { p += f / sr; if (p > 1) p -= 1; x[j] = a * Math.sin(TAU * p + I * Math.sin(TAU * p)) * Math.min(1, j / (0.002 * sr)); a *= kd; I = 0.16 + (I - 0.16) * ki; } K.ring(x, 0, [[f * 14.02 < sr * 0.4 ? f * 14.02 : f * 7.01, 0.18, 0.13], [f * 4.02, 0.4, 0.06]], 1, 0.0006); K.filt(x, 'pk', 260, 0.8, 2); return K.fin(x, { hp: 48, peak: 0.82, a: 0.0008, r: 0.2 }); }
/** Music box: a steel comb and somebody's childhood. */
const box = (K, m) => { const f = hz(m), x = K.buf(1.9); K.ring(x, 0, [[f, 1.7, 1], [f * 1.002, 1.5, 0.5], [f * 6.27, 0.22, 0.24], [f * 2, 0.6, 0.12]], 0.8, 0.0008); pickNoise(K, x, 5200, 0.08, 0.004); return K.fin(x, { hp: 200, peak: 0.75, a: 0.0004, r: 0.2 }); };
/** Bass with no frets and very good intentions. */
const fretless = (K, m, i) => { const f = hz(m), sec = 1.9, x = K.buf(sec); K.saw(x, 0, sec, (t) => f * (1 - 0.045 * Math.exp(-t * 14)) * (1 + 0.005 * Math.min(1, t * 1.5) * Math.sin(TAU * 5 * t + i)), decay(2.2, 0.8, 0.012), 0); K.sweep(x, 'lp', [[0, 1300], [0.09, 620], [0.3, 1000], [sec, 320]], 1.8); K.sine(x, 0, sec, f, decay(2.4, 0.6, 0.01)); return K.fin(K.drive(K.norm(x, 1), 1.5), { hp: 32, peak: 0.86, a: 0.003, r: 0.25 }); };
/** A metre of steel held in the teeth. Four mouth shapes. */
const jaw = (K, m, i) => { const f = hz(m), sec = 1.2, x = K.buf(sec); K.saw(x, 0, sec, f, decay(1.5, 1, 0.001), 0.06); const y = x.slice(), up = [[[0, 620], [0.16, 2100], [0.5, 900], [sec, 700]], [[0, 2300], [0.2, 700], [sec, 560]], [[0, 700], [0.1, 1500], [0.2, 700], [0.32, 1700], [sec, 600]], [[0, 1200], [0.3, 1900], [sec, 1000]]][i]; K.sweep(y, 'bp', up, 7); K.filt(x, 'lp', 520); K.add(x, y, 0, 2.6); pickNoise(K, x, 2600, 0.4, 0.008); return K.fin(x, { hp: 55, peak: 0.85, a: 0.0002, r: 0.15 }); };
/** Backing vocals by a bull moose who has practised. Vowel opens from "oo" toward "ah" as i goes up. */
function* croon(K, m, i) { const f = hz(m), sec = 2.2, x = yield* throat(K, { sec, L: 0.19, f0: (t) => f * (1 - 0.09 * Math.exp(-t * 11)) * (1 + 0.013 * Math.min(1, Math.max(0, t - 0.25) * 2.5) * Math.sin(TAU * 5.3 * t)), amp: curve([[0, 0], [0.11, 0.9], [0.6, 1], [1.7, 0.8], [sec, 0]]), air: 0.1, rough: 0.05, sub: 0, shape: (t, k) => (k === 0 ? (i ? 1.25 : 0.72) + 0.12 * Math.sin(TAU * 0.5 * t) : k === 1 ? (i ? 0.8 : 0.62) : 1), tilt: 1500, oq: 0.66 }); body(K, x, [[1100, 1.2, 3], [2500, 1.4, 4]]); return K.fin(x, { hp: 70, peak: 0.8, a: 0.004, r: 0.15 }); }

// ---------- hit ----------
/** Boot heel on a porch. */
const stomp = (K, i) => { const x = K.buf(0.42), t = 1 + 0.05 * (i - 1); K.sine(x, 0, 0.3, pitchCurve([[0, 150 * t], [0.025, 76 * t], [0.3, 56]]), decay(0.2, 0.7, 0.001), [[2, 0.5]]); K.ring(x, 0, [[118 * t, 0.16, 0.5], [205 * t, 0.13, 0.9], [342 * t, 0.1, 1], [610 * t, 0.06, 0.8], [980 * t, 0.035, 0.4]], 1, 0.0006); K.puff(x, 0, 0.09, 'bp', 480, 0.8, 2.6, 0.0006); K.puff(x, 0, 0.03, 'bp', 1500, 0.8, 1.6, 0.0004); K.grains(x, 0.01, 0.12, 9, { f: [2500, 6000], g: 0.16 }); return K.fin(K.drive(K.norm(x, 1), 2), { hp: 38, peak: 0.93, a: 0.0002 }); };
const clap = (K, i) => { const x = K.buf(0.32); for (const [q, g] of [[0, 0.9], [0.006 + 0.003 * i, 0.8], [0.013, 1], [0.021 + 0.002 * i, 0.6]]) { K.puff(x, q, 0.05, 'bp', K.rand(950, 1550), 1.1, g * 1.5, 0.0004); K.puff(x, q, 0.012, 'hp', 2400, 0.7, g * 0.6, 0.0002); } K.puff(x, 0.02, 0.16, 'bp', 1200, 0.7, 0.28, 0.004); return K.fin(x, { hp: 350, peak: 0.88, a: 0.0002 }); };
const snapF = (K, i) => { const x = K.buf(0.22); K.ring(x, 0, [[2150 + 120 * i, 0.03, 1], [3300, 0.02, 0.5], [1250, 0.025, 0.4]], 0.9, 0.0002); K.puff(x, 0, 0.02, 'bp', 2700, 0.8, 1, 0.0003); K.puff(x, 0.004, 0.1, 'bp', 2100, 0.7, 0.16, 0.003); return K.fin(x, { hp: 500, peak: 0.8, a: 0.0001 }); };
const brush = (K, i) => { const s = i === 2 ? 0.42 : 0.2, x = K.noise(s); K.filt(x, 'bp', i === 2 ? 4200 : 5200, 0.5); K.env(x, i === 2 ? [[0, 0], [0.16, 0.8], [0.3, 0.5], [s, 0]] : [[0, 0], [0.004, 1], [0.04, 0.4], [s, 0]]); if (i < 2) K.ring(x, 0, [[195, 0.07, 0.25], [330, 0.05, 0.18]], 1, 0.001); return K.fin(x, { hp: 160, peak: 0.7, a: 0.001 }); };
const spoons = (K, i) => { const x = K.buf(0.14), t = 1 + 0.07 * (i - 1); K.ring(x, 0, [[1850 * t, 0.045, 1], [2980 * t, 0.035, 0.9], [4700 * t, 0.02, 0.6], [7100 * t, 0.012, 0.3]], 1, 0.0002); K.ring(x, 0.012, [[2100 * t, 0.03, 1], [3500 * t, 0.02, 0.6]], 0.4, 0.0002); return K.fin(x, { hp: 700, peak: 0.8, a: 0.0001 }); };
const block = (K, i) => { const x = K.buf(0.2), f = [780, 590][i]; K.ring(x, 0, [[f, 0.07, 1], [f * 1.51, 0.045, 0.5], [f * 2.7, 0.02, 0.3]], 1, 0.0004); K.puff(x, 0, 0.008, 'bp', 2500, 0.8, 0.5, 0.0003); return K.fin(x, { hp: 250, peak: 0.8, a: 0.0002 }); };
const tamb = (K, i) => { const x = K.buf(0.32); for (let k = 0; k < 16; k++) { const f = K.rand(5200, 10800); K.ring(x, 0.02 * K.r(), [[f, K.rand(0.06, 0.2), 1]], K.rand(0.1, 0.4), 0.0004); } K.puff(x, 0, 0.06, 'hp', 6000, 0.7, 0.5 + 0.1 * i, 0.001); return K.fin(x, { hp: 2500, peak: 0.6, a: 0.0004 }); };
/** Drums you feel in your knees. i: 0 to 2 big, 3 and 4 small, 5 and 6 sticks on the rim. */
const taiko = (K, i) => { if (i > 4) { const x = K.buf(0.25); K.ring(x, 0, parts.wood(i > 5 ? 820 : 700, 0.8), 1, 0.0002); K.puff(x, 0, 0.02, 'bp', 2600, 0.8, 0.9, 0.0002); return K.fin(x, { hp: 250, peak: 0.85, a: 0.0001 }); } const big = i < 3, f = big ? [62, 58, 66][i] : [122, 138][i - 3], s = big ? 1.7 : 0.9, x = K.buf(s); K.sine(x, 0, s, (t) => f * (1 + 0.55 * Math.exp(-t * 34)), decay(big ? 0.95 : 0.45, big ? 0.8 : 0.9, 0.0015), [[2, 0.3]]); K.ring(x, 0, [[f * 1.59, 0.5, 0.7], [f * 2.14, 0.4, 0.75], [f * 2.65, 0.33, 0.65], [f * 3.5, 0.24, 0.5], [f * 4.9, 0.15, 0.4], [f * 6.6, 0.09, 0.3]], 1, 0.0008); K.puff(x, 0, 0.16, 'bp', big ? 340 : 620, 0.7, 4.2, 0.0008); K.puff(x, 0, 0.035, 'bp', 1700, 0.7, 2.2, 0.0003); K.drive(K.norm(x, 1), 2.1); return K.fin(x, { hp: 30, peak: 0.95, a: 0.0002, r: 0.2 }); };
const crash = (K) => { const x = K.buf(2.8); K.ring(x, 0, K.plate(46, 320, 12500, 2.2, 0.02), 0.2, 0.001); const n = K.noise(2.4); K.filt(n, 'hp', 3500); K.env(n, [[0, 0], [0.004, 1], [0.2, 0.45], [2.4, 0]]); K.add(x, n, 0, 0.5); return K.fin(x, { hp: 280, peak: 0.75, a: 0.0006, r: 0.6 }); };
const swell = (K) => { const s = 1.9, x = K.buf(s); K.ring(x, 0, K.plate(30, 400, 11000, 4, 0.02), 0.2, 0.01); const n = K.noise(s); K.filt(n, 'hp', 3000); K.add(x, n, 0, 0.6); for (let j = 0; j < x.length; j++) x[j] *= Math.pow(j / x.length, 3.2); return K.fin(x, { hp: 280, peak: 0.75, a: 0.01, r: 0.015 }); };
/** Two hunters, one fiddle, everybody shouts. */
const hey = function* (K, i) { const s = 0.5, x = K.buf(s); for (let k = 0; k < 4; k++) { const { x: y } = yield* speech(K, { phones: i ? 'hh:0.03 ow:0.2:0.4' : 'hh:0.03 ey:0.2:0.4', who: person({ pitch: 95 + 38 * k, wob: 0.2, seed: 60 + k }), style: 'shout' }); K.add(x, y, 0.012 * K.r(), 0.5); } return K.fin(x, { hp: 160, peak: 0.85, r: 0.05 }); };

/** The title card. Everything heavy in the building at once, then the room it happened in. Stereo. */
function* slam(K) {
  const s = 4.6, L = K.buf(s), sr = K.sr; K.sine(L, 0, 2.6, pitchCurve([[0, 150], [0.06, 62], [0.5, 46], [2.6, 34]]), decay(1.9, 1.5, 0.002), [[2, 0.3]]); for (const [q, i] of [[0, 0], [0.012, 1], [0.02, 3]]) { yield; K.add(L, taiko(K, i), q, 0.9); } yield; K.ring(L, 0, parts.horn(560), 0.9, 0.0002); K.ring(L, 0.016, parts.horn(640), 0.6, 0.0002); K.puff(L, 0, 0.35, 'bp', 520, 0.6, 2.6, 0.001); yield; K.drive(K.norm(L, 1), 2.4);
  const R = L.slice(); let k = 0; for (const m of [31, 38, 43, 50, 55]) { const b = brass(K, m, k); K.add(L, b, 0.004, k % 2 ? 0.16 : 0.24); K.add(R, b, 0.007, k % 2 ? 0.24 : 0.16); k++; yield; } const c = crash(K); K.add(L, c, 0, 0.34); K.add(R, c, 0.011, 0.34);
  for (const [ch, seed] of [[L, 0], [R, 1]]) { const n = K.pink(s); K.sweep(n, 'lp', [[0, 5200], [0.4, 1500], [s, 260]], 0.7); yield; K.env(n, (t) => 0.5 * Math.min(1, t * 90) * Math.exp(-t * 1.55)); K.add(ch, n); yield; for (let j = 1; j < 6; j++) { const d = Math.round((0.071 * j + 0.013 * seed) * sr), g = 0.24 * Math.pow(0.68, j); for (let q = ch.length - 1; q >= d; q--) ch[q] += ch[q - d] * g; } K.filt(ch, 'hp', 26); yield; }
  const p = Math.max(K.peak(L), K.peak(R)); for (const ch of [L, R]) { K.gain(ch, 0.97 / p); const e = Math.round(0.8 * sr); for (let j = 0; j < e; j++) ch[ch.length - 1 - j] *= j / e; } return [L, R];
}

/** notes: which pitches get recorded. n: takes per pitch, so fast repeats do not sound like a machine. g: level that makes one bar of each sit right. */
export const TUNED = {
  banjo: { notes: span(50, 80, 3), n: 2, sr: 32000, g: 0.5, first: 1, make: banjo }, guitar: { notes: span(40, 79, 4), n: 1, sr: 32000, g: 0.55, first: 1, make: guitar }, mandolin: { notes: span(55, 87, 4), n: 1, sr: 32000, g: 0.4, make: mandolin },
  chop: { notes: [55, 60, 62], n: 2, sr: 32000, g: 0.42, first: 1, make: chop }, strum: { notes: [43, 48, 50], n: 2, sr: 32000, g: 0.42, make: strum }, bass: { notes: span(31, 50, 4), n: 1, sr: 24000, g: 0.8, first: 1, make: bass }, pizz: { notes: span(43, 67, 4), n: 1, sr: 24000, g: 0.55, make: pizz },
  fiddle: { notes: span(55, 88, 3), n: 1, sr: 32000, g: 0.34, first: 1, make: fiddle }, harmonica: { notes: span(55, 84, 4), n: 1, sr: 24000, g: 0.36, make: harmonica }, brass: { notes: span(31, 59, 4), n: 1, sr: 24000, g: 0.5, make: brass }, stab: { notes: span(31, 62, 4), n: 1, sr: 24000, g: 0.6, make: stab }, slide: { notes: [46, 53], n: 1, sr: 24000, g: 0.6, make: slide },
  drone: { notes: [31, 38], n: 1, sr: 22050, g: 0.4, loop: true, make: drone }, thin: { notes: [86], n: 1, sr: 24000, g: 0.12, loop: true, make: thin },
  piano: { notes: span(36, 88, 4), n: 1, sr: 32000, g: 0.6, make: piano }, epiano: { notes: span(43, 83, 5), n: 1, sr: 32000, g: 0.45, make: epiano }, box: { notes: span(67, 91, 4), n: 1, sr: 32000, g: 0.4, make: box }, fretless: { notes: span(31, 50, 4), n: 1, sr: 22050, g: 0.75, make: fretless }, jaw: { notes: [43], n: 4, sr: 32000, g: 0.55, make: jaw }, croon: { notes: [43, 48, 52, 55, 59, 62], n: 2, sr: 24000, g: 0.4, make: croon },
};
export const DRUMS = {
  stompFoot: { n: 3, sr: 32000, g: 0.9, first: 1, make: stomp }, clap: { n: 3, sr: 32000, g: 0.5, first: 1, make: clap }, snap: { n: 2, sr: 32000, g: 0.4, make: snapF }, brush: { n: 3, sr: 32000, g: 0.3, pick: true, make: brush }, spoons: { n: 3, sr: 32000, g: 0.22, make: spoons }, block: { n: 2, sr: 32000, g: 0.35, pick: true, make: block }, tamb: { n: 2, sr: 32000, g: 0.24, make: tamb },
  taiko: { n: 7, sr: 32000, g: 0.95, pick: true, make: taiko }, crash: { n: 1, sr: 32000, g: 0.4, make: crash }, swell: { n: 1, sr: 32000, g: 0.35, make: swell }, hey: { n: 2, sr: 24000, g: 0.5, make: hey }, slam: { n: 1, sr: 44100, g: 1, first: 1, make: slam },
};
