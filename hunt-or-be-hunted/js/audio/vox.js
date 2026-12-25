// Source-filter voice: a glottal pulse train plus breath, through a chain of moving formant resonators, plus a separate hiss path
// for consonants. People, moose, wolves and bears are all this one throat in different sizes.
import { TAU, clamp } from './dsp.js';

export const BLOCK = 32;      // samples per control step
export const NF = 7;          // formants

/** Empty control tracks for `sec` seconds. Every track holds one value per BLOCK samples. */
export function tracks(K, sec) {
  const n = Math.ceil((sec * K.sr) / BLOCK) + 1, T = { n, sec, dt: BLOCK / K.sr, F: [], B: [] };
  for (const k of ['f0', 'amp', 'air', 'hiss', 'hissF', 'rough', 'sub']) T[k] = new Float32Array(n);
  for (let i = 0; i < NF; i++) { T.F.push(new Float32Array(n)); T.B.push(new Float32Array(n)); }
  T.tilt = 3200; T.open = 0.62; T.hissQ = 1.4; T.jitter = 0.006; T.shimmer = 0.05; return T;
}
/** Fill one track from a function of seconds. */
export const draw = (T, tr, f) => { for (let i = 0; i < T.n; i++) tr[i] = f(i * T.dt); };
/** Box blur, run twice: how a jaw and tongue slide between targets. */
export function glide(tr, half) { if (half < 1) return tr; for (let pass = 0; pass < 2; pass++) { const n = tr.length, c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + tr[i]; for (let i = 0; i < n; i++) { const a = Math.max(0, i - half), b = Math.min(n, i + half + 1); tr[i] = (c[b] - c[a]) / (b - a); } } return tr; }
/** Resonances of a plain tube closed at one end: what any throat of length L (metres) sounds like before the mouth shapes it. */
export function tube(T, L, open = 1) { for (let i = 0; i < NF; i++) { const f = ((2 * i + 1) * 343) / (4 * L); T.F[i].fill(f * (i ? 1 : 0.8 + 0.4 * open)); T.B[i].fill(45 + f * 0.055); } }

/** Render tracks to samples. A generator: yields now and then so long phrases can be spread over several frames. */
export function* vox(K, T) {
  const sr = K.sr, r = K.r, N = Math.round(T.sec * sr), out = new Float32Array(N), y1 = new Float64Array(NF), y2 = new Float64Array(NF), A = new Float64Array(NF), B = new Float64Array(NF), C = new Float64Array(NF);
  let ph = 0, cyc = 1, len = 1, alt = 0, tl = 0, s1 = 0, s2 = 0, g1 = 0, gk = 1, hp = 0, hx = 0; const tk = 1 - Math.exp((-TAU * T.tilt) / sr), OQ = T.open, qk = 1 / T.hissQ;
  for (let b = 0, i = 0; i < N; b++) {       // formants a small throat puts above the audible range are simply skipped
    const j = Math.min(b, T.n - 1), f0 = T.f0[j], amp = T.amp[j], air = T.air[j], hs = T.hiss[j], ro = T.rough[j], sub = T.sub[j], d = f0 / sr;
    for (let k = 0; k < NF; k++) { const f = T.F[k][j]; if (f > sr * 0.42) { A[k] = 1; B[k] = C[k] = 0; continue; } const c = -Math.exp((-TAU * T.B[k][j]) / sr), bb = 2 * Math.exp((-Math.PI * T.B[k][j]) / sr) * Math.cos((TAU * f) / sr); A[k] = 1 - bb - c; B[k] = bb; C[k] = c; }
    if (hs > 0) { g1 = Math.tan((Math.PI * Math.min(T.hissF[j], sr * 0.44)) / sr); gk = 1 / (1 + g1 * (g1 + qk)); }
    for (const e = Math.min(N, i + BLOCK); i < e; i++) {
      ph += d * len; if (ph >= 1) { ph -= 1; alt ^= 1; len = 1 + (r() - 0.5) * 2 * (T.jitter + ro * 0.16); cyc = (1 + (r() - 0.5) * 2 * (T.shimmer + ro * 0.75)) * (alt ? 1 - sub : 1); if (sub) len *= alt ? 1 + sub * 0.12 : 1 - sub * 0.12; }
      let g = 0; if (ph < OQ) { const u = ph / OQ; g = u * (2 - 3 * u); }
      const w = r() * 2 - 1; tl += tk * (g * amp * cyc - tl); let x = tl + w * air * (ph < OQ ? 0.1 : 0.045);
      for (let k = 0; k < NF; k++) { const y = A[k] * x + B[k] * y1[k] + C[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; x = y; }
      if (hs > 0) { const v3 = w - s2, v1 = gk * s1 + g1 * gk * v3, v2 = s2 + g1 * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; x += v1 * qk * hs * (amp > 0.05 && ph > OQ ? 0.3 : 1); }
      hp = 0.985 * (hp + x - hx); hx = x; out[i] = hp;
    }
    if ((b & 255) === 255) yield;
  }
  return out;
}

/** One-liner for animals: functions of time instead of tracks. o: {sec, L tube length, f0(t), amp(t), air(t), rough(t), sub(t), shape(t, i) -> formant multiplier, tilt, oq, bw, rasp: [level, Hz, q] throat noise that comes in bursts with the pulses} */
export function* throat(K, o) {
  const T = tracks(K, o.sec); tube(T, o.L); T.tilt = o.tilt ?? 2600; T.open = o.oq ?? 0.6; T.jitter = o.jitter ?? 0.012; T.shimmer = o.shimmer ?? 0.08; for (const k of ['f0', 'amp', 'air', 'rough', 'sub', 'hiss', 'hissF']) if (o[k] !== undefined) draw(T, T[k], typeof o[k] === 'function' ? o[k] : () => o[k]);
  if (o.rasp) { T.hissQ = o.rasp[2] ?? 0.8; T.hissF.fill(o.rasp[1]); for (let j = 0; j < T.n; j++) T.hiss[j] = T.amp[j] * o.rasp[0]; }
  if (o.shape) for (let i = 0; i < NF; i++) { const f = T.F[i]; for (let j = 0; j < T.n; j++) f[j] *= o.shape(j * T.dt, i); } if (o.bw) for (let i = 0; i < NF; i++) for (let j = 0; j < T.n; j++) T.B[i][j] *= o.bw;
  return yield* vox(K, T);
}
export { clamp };
