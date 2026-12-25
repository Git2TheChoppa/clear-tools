// The radio at the campground: the only tune this valley has, as a country waltz, through a loudspeaker the size of a biscuit.
import { TAU, hz, curve } from '../dsp.js';
import { notes } from './tunes.js';

const STEP = 60 / 104 / 2;   // two steps to a beat, three beats to a bar
const LEAD = notes('D5 - - - B4 A4 | /B4 - - - G4 - | E4 - - - G4 A4 | /B4 - - - - . | D5 - - - B4 A4 | /B4 - - - E5 D5 | C5 - A4 - F#4 - | G4 - - - . .');
const BASS = notes('G2 - . . . . | D2 - . . . . | C3 - . . . . | G2 - . . . . | G2 - . . . . | E2 - . . . . | D2 - . . . . | G2 - . D2 - .');
const CHORD = notes('. . B3+D4+G4 . B3+D4+G4 . | . . B3+D4+G4 . B3+D4+G4 . | . . C4+E4+G4 . C4+E4+G4 . | . . B3+D4+G4 . B3+D4+G4 . | . . B3+D4+G4 . B3+D4+G4 . | . . B3+E4+G4 . B3+E4+G4 . | . . C4+D4+F#4 . C4+D4+F#4 . | . . B3+D4+G4 . . .');

function* radio(K) {
  const len = LEAD.length * STEP, x = K.buf(len + 1.6);
  for (const [seq, part] of [[BASS, 0], [CHORD, 1], [LEAD, 2]]) for (let i = 0; i < seq.length; i++) {
    if (i % 4 === 3) yield; const e = seq[i], t = i * STEP; if (!e) continue; for (const m of e.m) {
      const f = hz(m); if (part === 0) K.add(x, K.pluck({ f, sec: 0.9, t60: 0.9, damp: 0.6, pos: 0.25, bright: 0.45 }), t, 1.1); else if (part === 1) K.add(x, K.pluck({ f, sec: 0.35, t60: 0.28, damp: 0.4, pos: 0.13, bright: 0.8 }), t + 0.006 * e.m.indexOf(m), 0.5);
      else { const d = e.len * STEP * 0.94, y = K.buf(d + 0.05); K.saw(y, 0, d, (s) => f * (e.slide >= 0 ? 1 - 0.056 * Math.exp(-s * 16) : 1) * (1 + 0.009 * Math.min(1, s * 3) * Math.sin(TAU * 5.4 * s)), curve([[0, 0], [0.04, 1], [d * 0.7, 0.75], [d, 0]])); K.filt(y, 'lp', 2600); K.add(x, y, t, 0.34); }
    }
  }
  const n = Math.round(len * K.sr), out = x.slice(0, n); for (let i = n; i < x.length; i++) out[i - n] += x[i];     // what rings past the end belongs to the beginning
  const hiss = K.noise(len); K.filt(hiss, 'bp', 2400, 0.5); K.norm(out, 1); K.add(out, hiss, 0, 0.035); yield; K.filt(out, 'hp', 420); K.filt(out, 'hp', 420); K.filt(out, 'pk', 1450, 1.6, 7); K.filt(out, 'lp', 3300); K.drive(K.norm(out, 1), 2.2); return K.norm(out, 0.7);
}
export default { radio: { n: 1, sr: 22050, g: 0.0991, loop: true, late: 1, make: radio } };
