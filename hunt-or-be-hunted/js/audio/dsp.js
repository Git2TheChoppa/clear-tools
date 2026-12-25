// Plain-JS sound kit. Works on Float32Arrays and knows nothing about WebAudio, so the same recipes run in a worker,
// on the main thread and in Node (that is how they are measured).
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const db = (d) => Math.pow(10, d / 20);
export const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Small fast random source. Not G.rng on purpose: sound variety must never change how the game plays. */
export function rng(seed = 1) { let s = (seed * 2654435761) >>> 0 || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let i = 0; i < 6; i++) r(); return r; }

/** One turn of a sine, looked up: several times quicker than working it out, and nobody can hear the difference. */
const TURN = Float32Array.from({ length: 4097 }, (_, i) => Math.sin((TAU * i) / 4096));

/** Breakpoints [[t, v], ...] -> function of t. Smooth corners unless `lin`. */
export function curve(pts, lin = false) {
  let i = 0; const n = pts.length;
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1]; if (t >= pts[n - 1][0]) return pts[n - 1][1];
    if (t < pts[i][0]) i = 0; while (t > pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1]; let k = (t - a[0]) / (b[0] - a[0]); if (!lin) k = k * k * (3 - 2 * k); return a[1] + (b[1] - a[1]) * k;
  };
}
/** Same, but moves in equal ratios. For pitches. */
export function pitchCurve(pts, lin) { const c = curve(pts.map(([t, f]) => [t, Math.log2(f)]), lin); return (t) => Math.pow(2, c(t)); }

/** Level function: quick attack, then exponential decay (t60 = seconds to -60 dB). */
export const decay = (t60, peak = 1, attack = 0.002) => (t) => (t < attack ? (peak * t) / attack : peak * Math.pow(0.001, (t - attack) / t60));

export class Kit {
  constructor(sr = 44100, seed = 1) { this.sr = sr; this.r = rng(seed); }
  rand(a = 0, b = 1) { return a + (b - a) * this.r(); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }
  buf(sec) { return new Float32Array(Math.max(1, Math.round(sec * this.sr))); }

  // ---------- sources ----------
  noise(sec) { const x = this.buf(sec), r = this.r; for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; }
  pink(sec) { const x = this.buf(sec), r = this.r; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0; for (let i = 0; i < x.length; i++) { const w = r() * 2 - 1; a = 0.99886 * a + w * 0.0555179; b = 0.99332 * b + w * 0.0750759; c = 0.969 * c + w * 0.153852; d = 0.8665 * d + w * 0.3104856; e = 0.55 * e + w * 0.5329522; f = -0.7616 * f - w * 0.016898; x[i] = (a + b + c + d + e + f + g + w * 0.5362) * 0.11; g = w * 0.115926; } return x; }
  brown(sec) { const x = this.buf(sec), r = this.r; let v = 0; for (let i = 0; i < x.length; i++) { v = 0.998 * v + (r() * 2 - 1) * 0.06; x[i] = v; } return x; }
  /** Sine whose pitch follows f(t) and level follows a(t). `h` adds harmonics [[n, gain], ...]. Adds into dst at `at`. */
  sine(dst, at, sec, f, a, h) {
    const sr = this.sr, o = Math.round(at * sr), n = Math.min(Math.round(sec * sr), dst.length - o); let ph = 0, fr = 0, am = 0, da = 0; const fn = typeof f === 'function', an = typeof a === 'function', over = h ? h.length : 0, times = Float64Array.from({ length: over }, (_, m) => h[m][0]), level = Float64Array.from({ length: over }, (_, m) => h[m][1]); if (!an) am = a; if (!fn) fr = f; else fr = f(0); if (an) am = a(0);
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) { const t = i / sr; if (fn) fr = f(t); if (an) da = (a(t + 32 / sr) - am) / 32; }
      ph += fr / sr; ph -= Math.floor(ph); am += da; let p = ph * 4096, j = p | 0, s = TURN[j] + (TURN[j + 1] - TURN[j]) * (p - j); for (let m = 0; m < over; m++) if (fr * times[m] < sr * 0.45) { p = ph * times[m]; p = (p - Math.floor(p)) * 4096; j = p | 0; s += (TURN[j] + (TURN[j + 1] - TURN[j]) * (p - j)) * level[m]; } dst[o + i] += s * am;
    } return dst;
  }
  /** Struck object: damped sines [[freq, t60, gain], ...] added into dst. */
  ring(dst, at, modes, gain = 1, soft = 0.0004) {
    const sr = this.sr, o = Math.round(at * sr);
    for (const [f, t60, g] of modes) {
      if (f > sr * 0.47) continue; const w = (TAU * f) / sr, r = Math.pow(0.001, 1 / (t60 * sr)), c = 2 * Math.cos(w) * r, rr = r * r, n = Math.min(dst.length - o, Math.round(t60 * 1.15 * sr)); let y1 = Math.sin(-w) / r, y2 = Math.sin(-2 * w) / rr; const k = g * gain, an = Math.max(1, soft * sr);
      for (let i = 0; i < n; i++) { const y = c * y1 - rr * y2; y2 = y1; y1 = y; dst[o + i] += y * k * (i < an ? i / an : 1); }
    } return dst;
  }

  /** A burst of filtered noise added into dst. */
  puff(dst, at, t60, type, f, q = 0.8, gain = 1, attack = 0.001) { const x = this.noise(Math.min(t60 * 1.1 + attack, dst.length / this.sr - at)); this.hit(x, attack, t60); this.filt(x, type, f, q); return this.add(dst, x, at, gain); }
  /** Air being pushed aside: noise whose colour follows f(t) and level follows a(t). */
  whoosh(dst, at, sec, f, a, q = 1.2, gain = 1) { const x = this.noise(sec); this.sweep(x, 'bp', f, q); this.env(x, a); return this.add(dst, x, at, gain); }
  /** Crowds of tiny clicks: gravel, snow, fire, twigs, leaves. shape > 1 packs them toward the start, fade 1 lets them die away. */
  grains(dst, at, sec, n, { f = [800, 4000], t60 = [0.002, 0.008], g = 1, shape = 1, power = 3, fade = 0 } = {}) {
    const r = this.r, sr = this.sr, lf = Math.log(f[1] / f[0]);
    for (let k = 0; k < n; k++) {
      const u = Math.pow(r(), shape), o = Math.round((at + sec * u) * sr), fr = f[0] * Math.exp(lf * r()), T = t60[0] + (t60[1] - t60[0]) * r(), w = (TAU * fr) / sr, d = Math.pow(0.001, 1 / (T * sr)), c = 2 * Math.cos(w) * d, dd = d * d, ph = r() * TAU, len = Math.min(dst.length - o, Math.round(T * sr)); let a = g * Math.pow(r(), power) * (1 - fade * u), y1 = Math.sin(ph - w) / d, y2 = Math.sin(ph - 2 * w) / dd; if (r() < 0.5) a = -a;
      for (let i = 0; i < len; i++) { const y = c * y1 - dd * y2; y2 = y1; y1 = y; dst[o + i] += y * a; }
    } return dst;
  }
  /** Resonances of a big flat thing: n of them between lo and hi Hz, uneven like real sheet metal. */
  plate(n, lo, hi, t60, dark = 0.5) { const out = []; for (let i = 0; i < n; i++) { const f = lo * Math.pow(hi / lo, (i + this.r() * 0.85) / n), k = lo / f; out.push([f, t60 * (0.5 + this.r()) * Math.pow(k, dark * 0.6), Math.pow(k, dark) * (0.4 + 0.8 * this.r()) * (this.r() < 0.5 ? -1 : 1)]); } return out; }

  // ---------- shaping ----------
  add(dst, src, at = 0, gain = 1) { const o = Math.round(at * this.sr), n = Math.min(src.length, dst.length - o); for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * gain; return dst; }
  gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
  /** Multiply by a level curve: function of seconds, or breakpoints. */
  env(x, a) { const f = typeof a === 'function' ? a : curve(a, true), sr = this.sr; let v = f(0), d = 0; for (let i = 0; i < x.length; i++) { if ((i & 15) === 0) d = (f((i + 16) / sr) - v) / 16; v += d; x[i] *= v; } return x; }
  /** Fast attack then exponential decay (time to -60 dB). */
  hit(x, attack, t60) { const sr = this.sr, k = Math.pow(0.001, 1 / (t60 * sr)), a = Math.max(1, attack * sr); let v = 1; for (let i = 0; i < x.length; i++) { if (i < a) x[i] *= i / a; else { x[i] *= v; v *= k; } } return x; }
  /** One biquad pass, in place. type: lp hp bp pk ls hs nt */
  filt(x, type, f, q = 0.707, g = 0) {
    const w = (TAU * Math.min(f, this.sr * 0.48)) / this.sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40); let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'nt') { b0 = b2 = 1; b1 = -2 * c; a0 = 1 + al; a1 = b1; a2 = 1 - al; } else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = b1; a2 = 1 - al / A; } else { const sg = type === 'ls' ? 1 : -1, r = 2 * Math.sqrt(A) * (s / 1.41421356), p = A + 1, m = A - 1; b0 = A * (p - sg * m * c + r); b1 = sg * 2 * A * (m - sg * p * c); b2 = A * (p - sg * m * c - r); a0 = p + sg * m * c + r; a1 = -sg * 2 * (m + sg * p * c); a2 = p + sg * m * c - r; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let z1 = 0, z2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; } return x;
  }
  /** State-variable filter whose cutoff follows f(t) (function or breakpoints). Stable under fast sweeps. */
  sweep(x, type, f, q = 0.707) {
    const fn = typeof f === 'function' ? f : pitchCurve(f), sr = this.sr, k = 1 / q; let a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0;
    for (let i = 0; i < x.length; i++) { if ((i & 15) === 0) { const g = Math.tan((Math.PI * Math.min(fn(i / sr), sr * 0.45)) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; } const v = x[i], v3 = v - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; x[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : v - k * v1 - v2; } return x;
  }
  /** Soft saturation. Adds body and lets a transient read loud without a tall peak. */
  drive(x, k = 2) { const n = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) * n; return x; }
  /** Play x back at a changing speed rate(t). */
  warp(x, rate) { const sr = this.sr, fn = typeof rate === 'function' ? rate : curve(rate); let p = 0; const out = new Float32Array(x.length); let v = fn(0); for (let i = 0; i < out.length; i++) { if ((i & 31) === 0) v = fn(i / sr); const j = Math.floor(p), u = p - j; if (j + 2 >= x.length) break; const a = j ? x[j - 1] : 0, b = x[j], c = x[j + 1], d = x[j + 2]; out[i] = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); p += v; } return out; }

  // ---------- finishing ----------
  peak(x) { let m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; }
  rms(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); }
  norm(x, to = 0.9) { const m = this.peak(x); return m > 1e-9 ? this.gain(x, to / m) : x; }
  /** Remove DC and drift with a gentle high-pass, then ramp both ends to zero so nothing clicks. */
  fin(x, { hp = 18, peak = 0.9, a = 0.0005, r = 0.02 } = {}) { if (hp) this.filt(x, 'hp', hp); this.norm(x, peak); const na = Math.max(1, Math.round(a * this.sr)), nr = Math.min(x.length, Math.round(r * this.sr)); for (let i = 0; i < na && i < x.length; i++) x[i] *= i / na; for (let i = 0; i < nr; i++) x[x.length - 1 - i] *= i / nr; return x; }
  /** Cut the silent tail off. */
  trim(x, floor = 0.0008) { let n = x.length; const f = floor * this.peak(x); while (n > 64 && Math.abs(x[n - 1]) < f) n--; return x.slice(0, n); }
  /** Seamless loop: the last `xf` seconds are blended into the start with equal power, then dropped. */
  loop(x, xf = 0.4) { const n = Math.round(xf * this.sr), L = x.length - n, out = x.slice(0, L); for (let i = 0; i < n; i++) { const k = i / n; out[i] = x[i] * Math.sqrt(k) + x[L + i] * Math.sqrt(1 - k); } return out; }

  // ---------- strings ----------
  /**
   * Plucked string (Karplus-Strong with tuned fractional delay).
   * f Hz, sec, t60 of the fundamental, damp 0..1 = how much faster the top dies, pos = where along the string it is plucked, bright = pick hardness 0..1
   */
  pluck({ f, sec = 1.5, t60 = 1.5, damp = 0.3, pos = 0.14, bright = 0.7, snap = 0 }) {
    const sr = this.sr, P = sr / f, s = clamp(damp) * 0.5, D = P - s, N = Math.floor(D - 0.2), fr = D - N, ap = (1 - fr) / (1 + fr), g = Math.pow(0.001, 1 / (t60 * f)), x = this.buf(sec), line = new Float32Array(N);
    // excitation: one period of noise shaped by pick hardness, combed by the pluck position
    const L = Math.ceil(P), ex = new Float32Array(L); let lp = 0; const k = 0.08 + 0.9 * bright * bright; for (let i = 0; i < L; i++) { const w = (this.r() * 2 - 1) * (1 - snap) + (i < L * 0.1 ? snap * 3 * Math.sin((Math.PI * i) / (L * 0.1)) : 0); lp += k * (w - lp); ex[i] = lp; }
    let m = 0; for (let i = 0; i < L; i++) m += ex[i]; m /= L; for (let i = 0; i < L; i++) ex[i] -= m;
    const pd = Math.max(1, Math.round(pos * P)); let i1 = 0, y1 = 0, a1 = 0, p = 0;
    for (let i = 0; i < x.length; i++) { const e = i < L ? ex[i] : 0, c = i - pd >= 0 && i - pd < L ? ex[i - pd] : 0; const d = line[p]; const y = ap * d + a1 - ap * y1; a1 = d; y1 = y; const v = e - c + g * ((1 - s) * y + s * i1); i1 = y; line[p] = v; if (++p >= N) p = 0; x[i] = v; }
    return x;
  }
  /** Band-limited saw / pulse following f(t). Adds into dst. shape 0 = saw, 0.05..0.5 = pulse width. */
  saw(dst, at, sec, f, a, shape = 0, phase = this.r()) {
    const sr = this.sr, o = Math.round(at * sr), n = Math.min(Math.round(sec * sr), dst.length - o), fn = typeof f === 'function', an = typeof a === 'function'; let ph = phase % 1, fr = fn ? f(0) : f, am = an ? a(0) : a, da = 0, w = shape;
    const blep = (t, d) => (t < d ? ((t /= d), t + t - t * t - 1) : t > 1 - d ? ((t = (t - 1) / d), t * t + t + t + 1) : 0);
    for (let i = 0; i < n; i++) { if ((i & 31) === 0) { const t = i / sr; if (fn) fr = f(t); if (an) da = (a(t + 32 / sr) - am) / 32; } am += da; const d = fr / sr; ph += d; if (ph >= 1) ph -= 1; let v = 2 * ph - 1 - blep(ph, d); if (w) { let q = ph + w; if (q >= 1) q -= 1; v = (v - (2 * q - 1 - blep(q, d))) * 0.7; } dst[o + i] += v * am; } return dst;
  }
}
