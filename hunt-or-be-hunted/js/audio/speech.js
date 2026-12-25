// Subtitles -> mouth noises. Spelling is turned into rough phonemes, phonemes into formant tracks, so the babble has the same
// syllables, stress and stretched vowels as the text on screen. Half understandable on purpose.
import { clamp, lerp, TAU, rng } from './dsp.js';
import { tracks, glide, vox, BLOCK, NF } from './vox.js';

// first three formants of an adult male, then where the mouth glides to for diphthongs
const VOWEL = {
  iy: [285, 2250, 2950], ih: [400, 1920, 2560], ey: [510, 1780, 2500, 345, 2150, 2720], eh: [570, 1750, 2500], ae: [710, 1640, 2450], aa: [750, 1140, 2500], ao: [600, 890, 2450], ow: [560, 940, 2400, 390, 830, 2350],
  uh: [450, 1040, 2300], uw: [325, 880, 2250], ah: [650, 1210, 2450], er: [490, 1350, 1700], ax: [500, 1450, 2500], ay: [770, 1210, 2500, 390, 2050, 2620], aw: [770, 1300, 2500, 430, 900, 2350], oy: [570, 880, 2450, 390, 1950, 2520],
};
// v voicing, h breath through the mouth, s hiss [level, Hz], F formant pull, d seconds, stop = shut the mouth first
const CONS = {
  m: { v: 0.5, F: [260, 1000, 2200], d: 0.07 }, n: { v: 0.5, F: [265, 1550, 2550], d: 0.062 }, ng: { v: 0.5, F: [265, 2050, 2650], d: 0.075 }, l: { v: 0.68, F: [370, 1150, 2750], d: 0.06 }, r: { v: 0.7, F: [350, 1200, 1580], d: 0.066 }, w: { v: 0.6, F: [310, 650, 2250], d: 0.062 }, y: { v: 0.65, F: [285, 2250, 3000], d: 0.05 }, hh: { h: 0.9, d: 0.06 },
  s: { s: [0.34, 6300], d: 0.095 }, z: { v: 0.35, s: [0.2, 6000], d: 0.075 }, sh: { s: [0.42, 2900], d: 0.1 }, zh: { v: 0.35, s: [0.22, 2700], d: 0.08 }, f: { s: [0.13, 4200], F: [330, 950, 2300], d: 0.085 }, v: { v: 0.45, s: [0.06, 4000], F: [300, 950, 2300], d: 0.06 }, th: { s: [0.1, 5200], F: [330, 1500, 2550], d: 0.07 }, dh: { v: 0.45, s: [0.04, 5000], F: [320, 1500, 2550], d: 0.045 },
  p: { stop: 1, F: [320, 780, 2200], b: [0.34, 900], h: 0.5, d: 0.05 }, b: { stop: 1, bar: 1, F: [300, 800, 2200], b: [0.16, 700], d: 0.042 }, t: { stop: 1, F: [330, 1780, 2650], b: [0.42, 4600], h: 0.5, d: 0.046 }, d: { stop: 1, bar: 1, F: [300, 1750, 2650], b: [0.22, 3900], d: 0.036 }, k: { stop: 1, F: [320, 1950, 2350], b: [0.4, 2000], h: 0.55, d: 0.05 }, g: { stop: 1, bar: 1, F: [300, 1900, 2350], b: [0.22, 1800], d: 0.04 },
  ch: { stop: 1, F: [320, 1850, 2550], b: [0.4, 3100], s: [0.36, 3000], d: 0.045 }, jh: { stop: 1, bar: 1, F: [300, 1850, 2550], b: [0.24, 2900], s: [0.2, 2800], v: 0.25, d: 0.04 },
};
const WORDS = { the: 'dh ax', of: 'ah v', to: 't uw', too: 't uw', you: 'y uw', your: 'y ao r', i: 'ay', is: 'ih z', his: 'hh ih z', was: 'w ah z', are: 'aa r', have: 'hh ae v', one: 'w ah n', two: 't uw', do: 'd uw', done: 'd ah n', gone: 'g ao n', said: 's eh d', they: 'dh ey', there: 'dh eh r', their: 'dh eh r', what: 'w ah t', who: 'hh uw', some: 's ah m', come: 'k ah m', love: 'l ah v', people: 'p iy p ax l', were: 'w er', where: 'w eh r', here: 'hh iy r', a: 'ax', an: 'ae n', and: 'ae n d', no: 'n ow', go: 'g ow', so: 's ow', oh: 'ow', give: 'g ih v', live: 'l ih v', does: 'd ah z', again: 'ax g eh n', always: 'ao l w ey z', sir: 's er', deer: 'd iy r', beer: 'b iy r', lady: 'l ey d iy', baby: 'b ey b iy', idea: 'ay d iy ax', move: 'm uw v', nothing: 'n ah th ih ng', something: 's ah m th ih ng', sorry: 's aa r iy', kyle: 'k ay l', buy: 'b ay', eye: 'ay', closed: 'k l ow z d', wife: 'w ay f', though: 'dh ow', this: 'dh ih s', that: 'dh ae t', them: 'dh eh m', then: 'dh eh n', than: 'dh ae n', with: 'w ih dh', big: 'b ih g', dude: 'd uw d', gun: 'g ah n', full: 'f uh l', put: 'p uh t', good: 'g uh d', look: 'l uh k', back: 'b ae k', hic: 'hh ih k', yo: 'y ow', video: 'v ih d iy ow', camera: 'k ae m r ax', animal: 'ae n ih m ax l' };
const RULES = [
  [/^kn/, 'n'], [/^wr/, 'r'], [/^wh/, 'w'], [/^y/, 'y'], [/tion/, 'sh ax n'], [/sion/, 'zh ax n'], [/ture/, 'ch er'], [/ought|aught/, 'ao t'], [/ough/, 'ow'], [/igh/, 'ay'], [/eigh/, 'ey'], [/tch/, 'ch'], [/dge?/, 'jh', /dge/], [/ck/, 'k'], [/ch/, 'ch'], [/sh/, 'sh'], [/th/, 'th'], [/ph/, 'f'], [/gh/, ''], [/ng/, 'ng'], [/qu/, 'k w'],
  [/ear|eer/, 'iy r'], [/air|are$/, 'eh r'], [/oor|our$|ore?/, 'ao r'], [/ar/, 'aa r'], [/er|ir|ur/, 'er'], [/ee|ea/, 'iy'], [/oo/, 'uw'], [/oa|oe/, 'ow'], [/ou/, 'aw'], [/ow$/, 'ow'], [/ow/, 'aw'], [/oi|oy/, 'oy'], [/ai|ay|ei|ey/, 'ey'], [/au|aw|al(?=[lk])/, 'ao'], [/ie(?=[ds]?$)/, 'ay'], [/ie/, 'iy'], [/ue|ew|eu/, 'uw'],
  [/a(?=[bcdfgklmnpstvz]e)/, 'ey'], [/i(?=[bcdfgklmnpstvz]e)/, 'ay'], [/o(?=[bcdfgklmnpstvz]e)/, 'ow'], [/u(?=[bcdfgklmnpstvz]e)/, 'uw'], [/[ae]l$|le$/, 'ax l'], [/e$/, ''], [/es$/, 'z'], [/ed$/, 'd'], [/y$/, 'iy'], [/y/, 'ih'], [/o$/, 'ow'], [/a$/, 'ax'], [/i$/, 'iy'],
  [/a/, 'ae'], [/e/, 'eh'], [/i/, 'ih'], [/o/, 'aa'], [/u/, 'ah'], [/x/, 'k s'], [/c(?=[eiy])/, 's'], [/c/, 'k'], [/g(?=[ei])/, 'jh'], [/j/, 'jh'], [/bb?/, 'b'], [/dd?/, 'd'], [/ff?/, 'f'], [/gg?/, 'g'], [/h/, 'hh'], [/kk?/, 'k'], [/ll?/, 'l'], [/mm?/, 'm'], [/nn?/, 'n'], [/pp?/, 'p'], [/rr?/, 'r'], [/ss?/, 's'], [/tt?/, 't'], [/vv?/, 'v'], [/w/, 'w'], [/zz?/, 'z'],
].map(([re, p]) => [new RegExp(re.source, 'y'), p ? p.split(' ') : []]);

/** Word -> [{p, long}]. Letters repeated three times or more ("NOOOO") mark that sound as stretched. */
export function phones(word) {
  let w = '', runs = []; const s = word.toLowerCase().replace(/[^a-z]/g, ''); for (let i = 0; i < s.length;) { let j = i; while (s[j] === s[i]) j++; const n = j - i; if (n >= 3) runs.push([w.length, n]); w += n >= 3 ? s[i] : s.slice(i, j); i = j; }
  if (!w) return []; const known = WORDS[w]; let out = [];
  if (known) out = known.split(' ').map((p) => ({ p, long: 1 })); else if (!/[aeiouy]/.test(w)) out = (w.length === 1 ? { m: ['m'], b: ['b', 'iy'], n: ['eh', 'n'], s: ['eh', 's'] }[w] || ['ah'] : [...w].flatMap((c) => (CONS[c] ? [c] : []))).map((p) => ({ p, long: 1 }));
  else { const mono = (w.match(/[aeiouy]+/g) || []).length === 1; for (let i = 0; i < w.length;) { let hit = false; if (mono && /^[^aeiouy]+[ey]$/.test(w) && i === w.length - 1) { out.push({ p: w[i] === 'y' ? 'ay' : 'iy', long: 1, at: i }); break; } for (const [re, p] of RULES) { re.lastIndex = i; const m = re.exec(w); if (m) { p.forEach((q) => out.push({ p: q, long: 1, at: i, end: i + m[0].length })); i += m[0].length; hit = true; break; } } if (!hit) i++; } }
  for (const [at, n] of runs) { let k = out.findIndex((q) => q.at !== undefined && q.at <= at && at < (q.end ?? 99)); if (k < 0) k = out.length - 1; while (k > 0 && !VOWEL[out[k].p]) k--; if (!VOWEL[out[k]?.p]) k = out.findIndex((q) => VOWEL[q.p]); if (k < 0) k = out.length - 1; if (out[k]) out[k].long = Math.max(out[k].long, 1 + n * 0.55); }
  return out;
}

/** Everything that makes one person sound like themselves. pitch and wob come from content/hunters.js. tract = size of the head: 1 = a man, 0.62 = a bull moose. */
export function person({ pitch = 140, wob = 0.2, seed = 1, female = false, tract = 0 } = {}) { const r = rng(seed), vary = 1 + (r() - 0.5) * 0.16; const p = pitch * vary * (female && pitch < 170 ? 1.45 : 1); return { pitch: p, wob, k: tract || clamp(0.86 + (p - 50) * 0.0014, 0.86, 1.12) * (female ? 1.08 : 1) * (1 + (r() - 0.5) * 0.06), gravel: clamp((125 - p) / 90, 0, 0.35) + r() * 0.12, nose: r() }; }

const STYLE = {
  talk: { up: 1.12, range: 0.2, rate: 1, effort: 0.45 }, mumble: { up: 1, range: 0.13, rate: 0.95, effort: 0.25 }, shout: { up: 1.62, range: 0.34, rate: 0.95, effort: 0.95 }, whisper: { up: 1, range: 0.1, rate: 1.1, effort: 0.2, air: 1 }, scream: { up: 2.1, range: 0.3, rate: 0.62, effort: 1 }, groan: { up: 0.92, range: 0.22, rate: 1.5, effort: 0.3 }, falsetto: { up: 2.7, range: 0.3, rate: 1.25, effort: 0.35 },
};
/** Guess how a line is said from how it is written. */
export const styleOf = (text, kind) => (STYLE[kind] ? kind : /[A-Z]{3}/.test(text) || text.includes('!') ? 'shout' : /^\W*\.\.\./.test(text) ? 'mumble' : 'talk');

/**
 * Render a line. Returns {x, loop}: loop = [from, to] seconds of a held vowel (screams), so it can last exactly as long as the flight.
 * o: {text | phones: 'uw:0.2 f', who: person(), style, hold: seconds of held vowel, fit: seconds by which the words before it should be out}
 */
export function* speech(K, { text = '', phones: raw, who = person(), style = 'talk', hold = 2.6, fit = 0 }) {
  const S = STYLE[style] || STYLE.talk, r = K.r, seg = [], scream = style === 'scream'; const add = (o) => seg.push(o);
  if (raw) for (const q of raw.split(' ')) { const [p, d, up] = q.split(':'); add({ p, long: 1, d: d ? +d : undefined, stress: 1, up: up ? +up : 0 }); }
  else {
    for (const w of text.replace(/[-–]/g, ' ').split(/\s+/)) {
      const ph = phones(w); if (ph.length) { let first = true; const loud = /[A-Z]{2}/.test(w); for (const q of ph) { const v = VOWEL[q.p]; add({ ...q, stress: v ? (first ? (ph.length < 3 && !loud ? 0.45 : 1) : 0.3) : 0, loud }); if (v) first = false; } }
      const e = w.match(/([.,!?…]+)["')]*$/); if (e) add({ rest: e[1].startsWith('..') || e[1] === '…' ? 0.34 : e[1][0] === ',' ? 0.1 : 0.2, end: e[1][0], ask: e[1].includes('?') });
    }
    while (seg.length && seg[seg.length - 1].rest !== undefined) { const e = seg.pop(); if (seg.length) seg[seg.length - 1].tail = e; }
  }
  if (!seg.length) add({ p: 'ah', long: 1, stress: 1 });
  let held = null; if (scream) { held = seg.filter((q) => VOWEL[q.p] && q.long > 1).pop() || seg.filter((q) => VOWEL[q.p]).pop(); if (held) { const i = seg.indexOf(held); if (i < seg.length - 1) seg.length = i + 1; } }
  // --- when does each sound happen ---
  let t = 0.012; for (const q of seg) { q.t = t; if (q.rest !== undefined) { q.len = q.rest * S.rate; t += q.len; continue; } const c = CONS[q.p]; if (c) { q.len = (q.d ?? c.d * (0.9 + r() * 0.25)) * (0.55 + 0.45 * S.rate); if (c.stop) q.len += c.s ? 0.075 : c.h ? 0.042 : 0.014; } else { const long = q === held ? 1 : q.long; q.len = q.d ?? (0.062 + 0.062 * q.stress) * long * S.rate * (0.9 + r() * 0.25) * (VOWEL[q.p].length > 3 ? 1.25 : 1); if (q === held) q.len = 0.34 + hold; } t += q.len; }
  if (held && fit && held.t > fit) { const s = Math.max(0.6, fit / held.t); for (const q of seg) { q.t *= s; if (q !== held) q.len *= s; } t = held.t + held.len; }
  const sec = t + (scream ? 0.02 : 0.09), T = tracks(K, sec), dt = T.dt, at = (s) => clamp(Math.round(s / dt), 0, T.n - 1), k = who.k, eff = S.effort;
  T.tilt = lerp(1500, 5200, eff); T.open = lerp(0.72, 0.46, eff); T.jitter = 0.008 + who.gravel * 0.02; T.shimmer = 0.06 + who.gravel * 0.2;
  // --- formants: hold each target over its segment, then let the mouth be lazy ---
  const HI = [3450, 4400, 5500, 6700], BW = [70, 95, 150, 230, 300, 380, 480]; let last = VOWEL.ax; const next = (i) => { for (let j = i + 1; j < seg.length; j++) if (VOWEL[seg[j].p]) return VOWEL[seg[j].p]; return last; };
  for (let i = 0; i < 4; i++) T.F[3 + i].fill(HI[i] * k); for (let i = 0; i < NF; i++) T.B[i].fill(BW[i] * (1 + 0.25 * eff));
  for (let i = 0; i < seg.length; i++) {
    const q = seg[i], a = at(q.t), b = at(q.t + q.len), v = VOWEL[q.p], c = CONS[q.p]; const tgt = v || (c?.F ? c.F : c ? next(i) : last), lo = v ? 1 + 0.14 * eff : 1;
    for (let j = a; j <= b; j++) { const u = b > a ? (j - a) / (b - a) : 0, g = v && v.length > 3 ? (q === held ? clamp((q.t + 0.12 - j * dt) / -0.25) * 0.8 : clamp((u - 0.3) / 0.6)) : 0; for (let f = 0; f < 3; f++) T.F[f][j] = (g ? lerp(tgt[f], tgt[f + 3], g) : tgt[f]) * k * (f ? 1 : lo); if (c && (q.p === 'm' || q.p === 'n' || q.p === 'ng')) { T.B[1][j] = 220; T.B[2][j] = 300; } }
    if (v) last = v.length > 3 ? v.slice(3) : v;
    // --- loudness, breath, hiss ---
    if (v) for (let j = a; j <= b; j++) { T.amp[j] = (S.air ? 0 : 1) * (q.stress ? 0.8 + 0.2 * q.stress : 0.72); T.air[j] = S.air ? 1 : 0.05 + 0.16 * (1 - eff) + (scream ? 0.14 : 0); }
    else if (c?.stop) { const rel = at(q.t + (c.bar ? 0.03 : 0.042) * (0.5 + 0.5 * S.rate)); for (let j = a; j < rel; j++) T.amp[j] = c.bar && !S.air ? 0.13 : 0; const be = Math.min(b, rel + Math.round(0.009 / dt)); for (let j = rel; j <= be; j++) { T.hiss[j] = c.b[0]; T.hissF[j] = c.b[1] * k; } for (let j = be + 1; j <= b; j++) { if (c.s) { T.hiss[j] = c.s[0]; T.hissF[j] = c.s[1] * k; T.amp[j] = c.v || 0; } else if (c.h) T.air[j] = c.h; else T.amp[j] = 0.6; } }
    else if (c) for (let j = a; j <= b; j++) { T.amp[j] = S.air ? 0 : c.v || 0; T.air[j] = S.air ? (c.v || 0) * 0.8 + (c.h || 0) : c.h || 0.03; if (c.s) { T.hiss[j] = c.s[0]; T.hissF[j] = c.s[1] * k; } }
  }
  for (let f = 0; f < 3; f++) glide(T.F[f], Math.round(0.016 / dt)); glide(T.amp, Math.round(0.006 / dt)); glide(T.air, Math.round(0.006 / dt)); glide(T.hiss, 2); for (let j = 1; j < T.n; j++) if (!T.hissF[j]) T.hissF[j] = T.hissF[j - 1] || 3000;
  // --- melody ---
  const total = held ? held.t : t, wobA = r() * 6, wobB = r() * 6, P0 = who.pitch * S.up, ask = seg.some((q) => q.tail?.ask), top = 330 + who.pitch * 1.45, fl = 5.6 + r() * 1.2;
  const L0 = held ? held.t + 0.46 : 0, L1 = held ? sec - 0.07 : 0, LP = L1 - L0;
  for (let j = 0; j < T.n; j++) {
    const s = j * dt, u = clamp(s / Math.max(0.2, total)); let f = 1 + S.range * (0.42 - 0.75 * u); f *= 1 + who.wob * 0.13 * Math.sin(s * 7.3 + wobA) + who.wob * 0.1 * Math.sin(s * 3.1 + wobB) + 0.012 * Math.sin(s * 34 + wobA);
    T.f0[j] = P0 * f; T.rough[j] = who.gravel * (scream ? 0.35 : 0.55) + (scream ? 0.1 : 0);
  }
  for (const q of seg) if (VOWEL[q.p] && q !== held) { const a = at(q.t - 0.03), b = at(q.t + q.len + 0.04), h = S.range * (q.stress * 0.85 + (q.loud ? 0.35 : 0)) * (0.7 + r() * 0.6) + (q.long > 1 ? 0.35 : 0) + (q.up || 0); for (let j = a; j <= b; j++) T.f0[j] *= 1 + h * Math.sin((Math.PI * (j - a)) / (b - a)); if (q.tail?.ask || (ask && q === seg[seg.length - 1])) for (let j = a; j <= b; j++) T.f0[j] *= 1 + 0.55 * ((j - a) / (b - a)) ** 2; else if (q.tail) for (let j = a; j <= b; j++) T.f0[j] *= 1 - 0.16 * ((j - a) / (b - a)); }
  if (held) {     // the held note: swoop up, then flail. Everything in the loop repeats a whole number of times so it can go round for ever.
    const vib = Math.round(fl * LP), slow = Math.max(1, Math.round(LP / 1.1)); const from = T.f0[Math.max(0, at(held.t) - 1)];
    for (let j = at(held.t); j < T.n; j++) { const s = j * dt - held.t, z = (j * dt - L0) / LP, rise = 1 - Math.exp(-s * 9); let f = from + (top - from) * rise; f *= 1 + (0.05 + 0.05 * who.wob) * Math.sin(TAU * vib * z) * clamp(s * 4) + (0.07 + 0.1 * who.wob) * Math.sin(TAU * slow * z + 1.2) * clamp(s * 3); const y = (z * slow) % 1; if (who.wob > 0.22 && z > 0 && y > 0.62 && y < 0.7) f *= 1.42; T.f0[j] = f; T.amp[j] = 1; T.rough[j] = 0.1 + 0.25 * Math.max(0, Math.sin(TAU * slow * z)); }
  } else { const e = at(sec - 0.09); for (let j = e; j < T.n; j++) { const g = 1 - (j - e) / (T.n - e); T.amp[j] *= g; T.air[j] *= g; } }
  if (style === 'groan') for (let j = 0; j < T.n; j++) T.sub[j] = 0.25;
  const x = yield* vox(K, T); K.filt(x, 'hp', 95); K.filt(x, 'pk', 2700, 0.9, 2 + 4 * eff); K.filt(x, 'hs', 4600, 0.7, 8 + 6 * eff); level(K, x, scream ? 0.75 : 0.55); K.norm(x, 0.85);
  if (held) { const a = Math.round(L0 * K.sr), b = Math.round(L1 * K.sr), n = Math.round(0.055 * K.sr); for (let i = 0; i < n; i++) { const m = i / n; x[b - n + i] = x[b - n + i] * Math.sqrt(1 - m) + x[a - n + i] * Math.sqrt(m); } return { x: x.slice(0, b + 8), loop: [L0, L1] }; }
  K.fin(x, { hp: 0, peak: 0.85, a: 0.003, r: 0.03 }); return { x, loop: null };
}
/** Even out loud vowels and quiet consonants so words survive distance and laptop speakers. k 0..1 */
export function level(K, x, k) { let e = 0; const a = 1 - Math.exp(-1 / (0.004 * K.sr)), r = 1 - Math.exp(-1 / (0.09 * K.sr)), ref = K.rms(x) * 1.4; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); e += (v > e ? a : r) * (v - e); x[i] *= Math.pow(ref / (e + ref * 0.12), k); } return x; }
export { BLOCK };
