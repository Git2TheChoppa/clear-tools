// Subtitles -> mouth noises. Spelling is turned into phonemes and phonemes into formant tracks, so that people say what the bubble says,
// with its stress and its stretched vowels.
import { clamp, lerp, TAU, rng } from './dsp.js';
import { tracks, glide, vox, BLOCK, NF } from './vox.js';
import { WORDS } from './lexicon.js';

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
const RULES = [
  [/^kn|^gn/, 'n'], [/^g(?=[ei])/, 'g'], [/^some/, 's ah m'], [/other/, 'ah dh er'], [/^every/, 'eh v r iy'], [/^any/, 'eh n iy'], [/where/, 'w eh r'], [/there/, 'dh eh r'], [/^th(?=[aeo][mny s]|at|ey|is|us)/, 'dh'], [/^wr/, 'r'], [/^who/, 'hh uw'], [/^wh/, 'w'], [/^y/, 'y'], [/tion|ssion|cian/, 'sh ax n'], [/sion/, 'zh ax n'], [/ture/, 'ch er'], [/sure$/, 'zh er'], [/ought|aught/, 'ao t'], [/ould/, 'uh d'], [/ough/, 'ah f'], [/igh/, 'ay'], [/eigh/, 'ey'], [/ign$/, 'ay n'], [/tch/, 'ch'], [/dge/, 'jh'], [/ck/, 'k'], [/ch/, 'ch'], [/sch/, 's k'], [/sh/, 'sh'],
  [/th(?=er|e$)/, 'dh'], [/th/, 'th'], [/ph/, 'f'], [/gh/, ''], [/ng(?=[lr]|er)/, 'ng g'], [/ng/, 'ng'], [/n(?=k|x|qu|ch?t)/, 'ng'], [/mb$|mn$/, 'm'], [/qua/, 'k w aa'], [/qu/, 'k w'], [/wor/, 'w er'], [/war/, 'w ao r'], [/wa(?=tch|nt|nd|ter|sh|ll|s$|sp|mp|ff)/, 'w aa'], [/ous$/, 'ax s'], [/ful$/, 'f ax l'], [/ment$/, 'm ax n t'], [/ness$/, 'n ax s'], [/less$/, 'l ax s'], [/[ai]ble$/, 'ax b ax l'], [/ary$/, 'eh r iy'], [/ity$/, 'ax t iy'], [/ance$|ence$/, 'ax n s'], [/ant$|ent$/, 'ax n t', 2],
  [/oor/, 'ao r'], [/ear(?=[lnt]|ch)/, 'er'], [/ear|eer|ier(?=[cs])/, 'iy r'], [/air|are$/, 'eh r'], [/our$|ore?/, 'ao r'], [/ar$/, 'er', 2], [/arr/, 'eh r'], [/ar/, 'aa r'], [/err/, 'eh r'], [/ire$/, 'ay er'], [/er|ir|ur/, 'er'], [/ead(?!e)/, 'eh d'], [/ee|ea/, 'iy'], [/ook/, 'uh k'], [/ood$/, 'uh d'], [/oo/, 'uw'], [/oa|oe/, 'ow'], [/own$/, 'ow n'], [/ou/, 'aw'], [/ow$/, 'ow'], [/ow/, 'aw'], [/oi|oy/, 'oy'], [/ai|ay|ei|ey/, 'ey'], [/alf$/, 'ae f'], [/alm/, 'aa m'], [/all/, 'ao l'], [/alk/, 'ao k'], [/alt/, 'ao l t'], [/au|aw/, 'ao'], [/ie(?=[ds]?$)/, 'ay'], [/ie/, 'iy'], [/ue|ew|eu/, 'uw'],
  [/ol[dt]/, 'ow l d'], [/ost$/, 'ow s t'], [/ind$/, 'ay n d'], [/ild$/, 'ay l d'], [/a(?=[bcdfgklmnpstvz]e|nge|ste)/, 'ey'], [/i(?=[bcdfgklmnpstvz]e)/, 'ay'], [/o(?=[bcdfgklmnpstvz]e)/, 'ow'], [/u(?=[bcdfgklmnpstvz]e)/, 'uw'], [/e(?=[bcdfgklmnpstvz]e$)/, 'iy'], [/[ae]l$|le$/, 'ax l'], [/[aeo]n$/, 'ax n', 2], [/et$/, 'ax t', 2], [/e$/, ''], [/y$/, 'iy'], [/y/, 'ih'], [/o$/, 'ow'], [/a$/, 'ax'], [/i$/, 'iy'],
  [/a/, 'ae'], [/e/, 'eh'], [/i/, 'ih'], [/o/, 'aa'], [/u/, 'ah'], [/x/, 'k s'], [/cc(?=[ei])/, 'k s'], [/c(?=[eiy])/, 's'], [/cc?/, 'k'], [/g(?=[ei])/, 'jh'], [/j/, 'jh'], [/bb?/, 'b'], [/dd?/, 'd'], [/ff?/, 'f'], [/gg?/, 'g'], [/h/, 'hh'], [/kk?/, 'k'], [/ll?/, 'l'], [/mm?/, 'm'], [/nn?/, 'n'], [/pp?/, 'p'], [/rr?/, 'r'], [/ss?/, 's'], [/tt?/, 't'], [/vv?/, 'v'], [/w/, 'w'], [/zz?/, 'z'],
].map(([re, p, from = 0]) => [new RegExp(re.source, 'y'), p ? p.split(' ') : [], from]);      // from = only this many letters into the word or later, so that "man" and "pet" keep their vowels
const MUTE = new Set('p t k f th s sh ch'.split(' ')), HISS = new Set('s z sh zh ch jh'.split(' ')), HUM = { m: ['m'], b: ['b', 'iy'], n: ['eh', 'n'], s: ['eh', 's'], z: ['z'] };

/** By the letters. */
function spell(w) {
  const out = [], mono = (w.match(/[aeiouy]+/g) || []).length === 1; if (mono && /^[^aeiouy]+[ey]$/.test(w)) return [...spell(w.slice(0, -1) + 'x').slice(0, -2), w.endsWith('y') ? 'ay' : 'iy'];
  for (let i = 0; i < w.length;) { let n = 1; for (const [re, p, from] of RULES) { re.lastIndex = i; const m = i >= from && (!from || /[aeiouy]/.test(w.slice(0, i))) && re.exec(w); if (m) { out.push(...p); n = m[0].length; break; } } i += n; } return out;
}
/** By heart, else by its stem and ending ("moved" is "move" and a d), else by the letters. */
function sounds(w) {
  if (WORDS.has(w)) return WORDS.get(w); const m = /^(.*[aeiouy].*)(ed|ing|s)$/.exec(w); if (!m || /(ss|us|is|eed)$/.test(w)) return spell(w); let b = m[1]; const end = m[2];
  if (end === 's') { if (/(ss|sh|ch|x|zz)e$/.test(b)) b = b.slice(0, -1); else if (/[^aeiou]ie$/.test(b)) b = b.slice(0, -2) + 'y'; }
  else if (!WORDS.has(b)) { if (WORDS.has(b + 'e')) b += 'e'; else if (/([^lszf])\1$/.test(b)) b = b.slice(0, -1); else if (/[^aeiou]i$/.test(b) && end === 'ed') b = b.slice(0, -1) + 'y'; else if (/^[^aeiouy]*[aeiouy][^aeiouywx]$/.test(b) || (/[cgsvzu]$/.test(b) && !/(ng|ss)$/.test(b))) b += 'e'; }
  const p = sounds(b), z = p[p.length - 1]; return [...p, ...(end === 'ing' ? ['ih', 'ng'] : end === 's' ? (HISS.has(z) ? ['ax', 'z'] : MUTE.has(z) ? ['s'] : ['z']) : z === 't' || z === 'd' ? ['ax', 'd'] : MUTE.has(z) ? ['t'] : ['d'])];
}
/** Words whose stretched letter was a double one to begin with: TREEEE, SHOOOOT, SPEEEECH, WELLLL. */
const DOUBLE = /^[^aeiouy]*(ee|(ee|oo)(ch|th|sh|[^aeiouy])|[aeiu]ll)$/, RUN = /([a-z])\1{2,}/g;

/** Word -> [{p, long, stress}]. Letters repeated three times or more ("NOOOO") mark that sound as stretched. */
export function phones(word) {
  const s = word.toLowerCase().replace(/[^a-z]/g, ''), twice = s.replace(RUN, '$1$1'), keep = twice !== s.replace(RUN, '$1') && (WORDS.has(twice) || DOUBLE.test(twice)) ? '$1$1' : '$1', w = s.replace(RUN, keep); if (!w) return [];
  const p = /[aeiouy]/.test(w) || WORDS.has(w) ? sounds(w) : w.length === 1 ? HUM[w] || ['ah'] : [...w].flatMap((c) => (CONS[c] ? [c] : [])), main = Math.max(0, p.filter((q) => VOWEL[q.replace('1', '')]).findIndex((q) => q.endsWith('1'))); let n = -1; const out = p.map((q) => { q = q.replace('1', ''); return VOWEL[q] ? { p: q, long: 1, stress: ++n === main ? 1 : q === 'ax' || q === 'ih' ? 0.25 : 0.45 } : { p: q, long: 1, stress: 0 }; });
  const full = out.filter((q) => q.stress); for (const m of s.matchAll(RUN)) { const at = s.slice(0, m.index).replace(RUN, keep).length, late = !/[aeiouy]/.test(w.slice(at + 1).replace(/^[aeiouy]+/, '').replace(/e[ds]?$/, '')), i = late ? full.length - 1 : Math.min(full.length - 1, (w.slice(0, at + 1).match(/[aeiouy]+/g) || ['']).length - 1), q = full[i] || out[out.length - 1]; q.long = Math.max(q.long, 1 + m[0].length * 0.55); }
  return out;
}

/** Everything that makes one person sound like themselves. pitch and wob come from content/hunters.js. tract = size of the head: 1 = a man, 0.62 = a bull moose. */
export function person({ pitch = 140, wob = 0.2, seed = 1, female = false, tract = 0 } = {}) { const r = rng(seed), vary = 1 + (r() - 0.5) * 0.16; const p = pitch * vary * (female && pitch < 170 ? 1.45 : 1); return { pitch: p, wob, k: tract || clamp(0.86 + (p - 50) * 0.0014, 0.86, 1.12) * (female ? 1.08 : 1) * (1 + (r() - 0.5) * 0.06), gravel: clamp((125 - p) / 90, 0, 0.35) + r() * 0.12, nose: r() }; }

/** Little words that nobody stresses. */
const WEAK = new Set('a an the of to in on at is it its and or but if as am are was were be been he she we they you i me my his him her our your them us that this there for from with by has have had do does did will would can could should than so'.split(' '));
const STYLE = {
  talk: { up: 1.12, range: 0.2, rate: 1, effort: 0.45 }, mumble: { up: 1, range: 0.13, rate: 0.95, effort: 0.25 }, shout: { up: 1.62, range: 0.34, rate: 0.95, effort: 0.95 }, whisper: { up: 1, range: 0.1, rate: 1.1, effort: 0.2, air: 1 }, scream: { up: 1.5, range: 0.3, rate: 0.92, effort: 1 }, groan: { up: 0.92, range: 0.22, rate: 1.5, effort: 0.3 }, falsetto: { up: 2.7, range: 0.3, rate: 1.25, effort: 0.35 },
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
    const calm = /[a-z]/.test(text), end = () => { const q = seg.filter((s) => VOWEL[s.p]).pop(); if (q) q.fin = 1; };
    for (const w of text.replace(/[-–]/g, ' ').split(/\s+/)) {
      const loud = calm && /[A-Z]{2}/.test(w), k = !loud && WEAK.has(w.toLowerCase().replace(/[^a-z]/g, '')) ? 0.45 : 1; for (const q of phones(w)) add({ ...q, stress: q.stress * k, loud });
      const e = w.match(/([.,!?…]+)["')]*$/); if (e) end(), add({ rest: e[1].startsWith('..') || e[1] === '…' ? 0.34 : e[1][0] === ',' ? 0.1 : 0.2, end: e[1][0], ask: e[1].includes('?') });
    }
    end(); while (seg.length && seg[seg.length - 1].rest !== undefined) { const e = seg.pop(); if (seg.length) seg[seg.length - 1].tail = e; }
  }
  if (!seg.length) add({ p: 'ah', long: 1, stress: 1 });
  let held = null; if (scream) { const vs = seg.filter((q) => VOWEL[q.p]); held = vs.slice(-3).filter((q) => q.long > 1).pop() || vs.pop(); if (held) seg.length = seg.indexOf(held) + 1; }      // a stretched word followed by half a sentence is not the end of it
  // --- when does each sound happen ---
  let t = 0.012; for (const q of seg) { q.t = t; if (q.rest !== undefined) { q.len = q.rest * S.rate; t += q.len; continue; } const c = CONS[q.p]; if (c) { q.len = (q.d ?? c.d * (0.9 + r() * 0.25)) * (0.55 + 0.45 * S.rate); if (c.stop) q.len += c.s ? 0.075 : c.h ? 0.042 : 0.014; } else { const long = q === held ? 1 : q.long; q.len = q.d ?? (0.05 + 0.085 * q.stress) * long * S.rate * (0.9 + r() * 0.25) * (VOWEL[q.p].length > 3 ? 1.25 : 1) * (q.fin ? 1.35 : 1); if (q === held) q.len = 0.34 + hold; } t += q.len; }
  if (held && fit && held.t > fit) { const s = Math.max(0.7, fit / held.t); for (const q of seg) { q.t *= s; if (q !== held) q.len *= s; } t = held.t + held.len; }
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
    for (let j = at(held.t); j < T.n; j++) { const s = j * dt - held.t, z = (j * dt - L0) / LP, rise = 1 - Math.exp(-Math.max(0, s - 0.1) * 7); let f = from + (top - from) * rise; f *= 1 + (0.05 + 0.05 * who.wob) * Math.sin(TAU * vib * z) * clamp(s * 4) + (0.07 + 0.1 * who.wob) * Math.sin(TAU * slow * z + 1.2) * clamp(s * 3); const y = (z * slow) % 1; if (who.wob > 0.22 && z > 0 && y > 0.62 && y < 0.7) f *= 1.42; T.f0[j] = f; T.amp[j] = 1; T.rough[j] = 0.1 + 0.25 * Math.max(0, Math.sin(TAU * slow * z)); }
  } else { const e = at(sec - 0.09); for (let j = e; j < T.n; j++) { const g = 1 - (j - e) / (T.n - e); T.amp[j] *= g; T.air[j] *= g; } }
  if (style === 'groan') for (let j = 0; j < T.n; j++) T.sub[j] = 0.25;
  const x = yield* vox(K, T); K.filt(x, 'hp', 95); K.filt(x, 'pk', 2700, 0.9, 2 + 4 * eff); K.filt(x, 'hs', 4600, 0.7, 8); level(K, x, scream ? 0.75 : 0.55); K.norm(x, 0.85);
  if (held) { const a = Math.round(L0 * K.sr), b = Math.round(L1 * K.sr), n = Math.round(0.055 * K.sr); for (let i = 0; i < n; i++) { const m = i / n; x[b - n + i] = x[b - n + i] * Math.sqrt(1 - m) + x[a - n + i] * Math.sqrt(m); } return { x: x.slice(0, b + 8), loop: [L0, L1] }; }
  K.fin(x, { hp: 0, peak: 0.85, a: 0.003, r: 0.03 }); return { x, loop: null };
}
/** Even out loud vowels and quiet consonants so words survive distance and laptop speakers. k 0..1 */
export function level(K, x, k) { let e = 0; const a = 1 - Math.exp(-1 / (0.004 * K.sr)), r = 1 - Math.exp(-1 / (0.09 * K.sr)), ref = K.rms(x) * 1.4; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); e += (v > e ? a : r) * (v - e); x[i] *= Math.pow(ref / (e + ref * 0.12), k); } return x; }
export { BLOCK };
