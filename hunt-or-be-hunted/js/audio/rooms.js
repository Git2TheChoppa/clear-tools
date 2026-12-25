// Impulse responses: what a hand clap would sound like in each place, made from decaying noise. Must be cooked at the context's own rate.
// Convolving costs more than the rest of the mix together, so these are mono and short, and only one of the outdoor ones runs at a time. The
// engine makes them wide, and a place that rings for longer goes round again through a delay, quieter and darker every time.

/** t60 = seconds to silence for lows, mids and highs. early = [count, from, to] single reflections off the nearest trees. sec = length of one round. */
function room(K, { sec, pre, t60, early, build, bright }) {
  const seam = Math.min(3 * build, 0.3 * sec), x = K.buf(pre + sec + seam), o = Math.round(pre * K.sr);
  for (const [type, f, t, g] of [['lp', 320, t60[0], 0.9], ['bp', 900, t60[1], 1.5], ['hp', 2600, t60[2], bright]]) {
    const n = K.noise(sec + seam), k = Math.log(1000) / t; if (type === 'bp') { K.filt(n, 'hp', 320); K.filt(n, 'lp', 2600); } else K.filt(n, type, f);
    K.env(n, (s) => g * Math.exp(-k * s) * (1 - Math.exp(-s / build)) * (s > sec ? Math.cos((Math.PI / 2) * Math.min(1, (s - sec) / seam)) : 1)); for (let i = 0; i < n.length; i++) x[o + i] += n[i];      // the end fades as the next round begins
  }
  for (let i = 0; i < early[0]; i++) { const t = early[1] + (early[2] - early[1]) * K.r() ** 1.4, g = (0.9 - 0.7 * ((t - early[1]) / (early[2] - early[1]))) * (K.r() < 0.5 ? -1 : 1), f = K.rand(500, 2600); K.sine(x, t, 0.004, f, (s) => 0.8 * g * Math.sin((Math.PI * s) / 0.004)); }
  return K.filt(x, 'hp', 110);
}
/** g = how loud the whole answer is, whatever its length. */
const level = (K, x, g) => K.gain(x, (55 * g) / K.sr / K.rms(x));
/** Two kilometres of forest and one lake. */
const valley = (K) => room(K, { sec: 0.62, pre: 0.034, t60: [3.4, 3, 1.15], early: [16, 0.02, 0.26], build: 0.05, bright: 0.5 });
/** Trunks: a short bright scatter with no walls. */
const trunks = (K) => room(K, { sec: 0.42, pre: 0.006, t60: [0.6, 1.05, 0.62], early: [34, 0.008, 0.16], build: 0.012, bright: 0.8 });
const outdoors = (far, near) => (K) => [K.add(level(K, valley(K), far), level(K, trunks(K), near))];
/** make = the response; again = [seconds per round, level of the next round, how dark it gets in Hz]; wide = seconds between the two copies that make it stereo */
export const ROOMS = {
  /** Out in the open: mostly the far side of the valley. */
  ir_open: { make: outdoors(0.69, 0.225), again: [0.62, 0.34, 2200], wide: 0.023 },
  /** Under the trees: mostly the nearest trunks. */
  ir_wood: { make: outdoors(0.47, 0.6), again: [0.62, 0.28, 2200], wide: 0.017 },
  /** Where the band sits: a wooden hall with a low ceiling. */
  ir_music: { make: (K) => [level(K, room(K, { sec: 0.42, pre: 0.014, t60: [1.3, 1.7, 1.0], early: [12, 0.012, 0.07], build: 0.018, bright: 0.7 }), 1.26)], again: [0.42, 0.22, 3400], wide: 0.013 },
};
