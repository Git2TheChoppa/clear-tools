// The sheet music. Everything grows from one tune, sung on the title of the game: HUNT (D) or be (B A) HUN- (B flat sliding to B) -ted (G).
//
// One token = one step. Notes: C4, F#3, Bb4. "+" stacks notes. "-" holds the previous one. "." is a rest.
// "!" after a note = accent, "," = soft, "/" before it = slide in from a semitone below. "|" is only there for the reader.
// Drums: one character per step. X loud, x normal, o soft, digits pick a particular drum.
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (s) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
/** Text -> one entry per step: null, or {m: [notes], v: loudness, slide: index of the note that slides or -1, len: steps}. */
export function notes(text) {
  const out = []; let last = null;
  for (const tok of text.split(/\s+/)) { if (!tok || tok === '|') continue; if (tok === '-') { if (last) last.len++; out.push(null); continue; } if (tok === '.') { last = null; out.push(null); continue; } const m = /^([^!,]+)([!,]?)$/.exec(tok), all = m[1].split('+'); last = { m: all.map((n) => midi(n.replace('/', ''))), v: m[2] === '!' ? 1 : m[2] === ',' ? 0.42 : 0.7, slide: all.findIndex((n) => n[0] === '/'), len: 1 }; out.push(last); }
  return out;
}
export const drums = (text) => [...text.replace(/[\s|]/g, '')].map((c) => (c === '.' ? null : { v: c === 'X' ? 1 : c === 'o' ? 0.4 : c === 'x' ? 0.7 : 0.9, i: /\d/.test(c) ? +c : undefined, len: 1 }));
const rep = (s, n) => Array(n).fill(s).join(' ');

// ---------- the charge ----------
// Two strains of eight bars: the tune at home in G, and then away from it (C G C G F C D D).
const CALL = 'D4! B3, G4, B3! D4, G4, A3! G4, /B3! D4, G4, G3! D4, G4, E3 D4,';
export const breakdown = {
  bpm: 160, steps: 4, len: 256, layers: [
    { inst: 'banjo', at: 1, g: 1, pan: -0.12, seq: notes(`${CALL} | G3! D4, G4, A3! D4, G4, /B3! G4, D4! B3, G4, E4! B3, G4, D4! B3, | ${CALL} | G3! D4, G4, E3! D4, G4, D3! G4, E3! D4, G3! D4, /A#3! B3 D4 G4 |
      E4! C4, G4, C4! E4, G4, A3! G4, /E4! C4, G4, C4! E4, G4, D4! C4, | D4! B3, G4, B3! D4, G4, A3! G4, /B3! D4, G4, G3! D4, G4, A3! D4, | D4! A3, F#4, A3! D4, F#4, F#3! D4, A3! D4, F#4, C4! D4, F#4, A3! D4, | G3! G4, A3! /B3! G4, D4! G4, E4! G4! D4, B3, G3! D3! E3! F#3! . |
      E4! C4, G4, E4! C4, G4, D4! G4, C4! E4, G4, C4! E4, G4, A3 C4, | D4! B3, G4, D4! B3, G4, A3! G4, /B3! D4, G4, B3! D4, G4, G3 B3, | E4! C4, G4, G4! E4, G4, E4! G4, D4! C4, G4, E4! C4, G4, A3 C4, | D4! B3, G4, B3! D4, G4, A3! G4, G3! B3, D4, E4! D4, B3, G3 A3, |
      F4! C4, G4, F4! C4, G4, A3! G4, C4! F4, G4, A3! C4, G4, F3 A3, | E4! C4, G4, C4! E4, G4, G3! G4, A3! C4, G4, E4! C4, G4, D4 E4, | F#4! D4, A3, F#4! D4, A3, E4! A3, D4! A3, F#4, D4! A3, F#4, C4 D4, | A4! F#4, D4, A4! F#4, D4, G4! F#4, E4! D4, C4, A3! F#3, A3, C4 D4,`) },
    { inst: 'bass', at: 1, g: 0.9, pan: 0, seq: notes(`G2! - - . D2 - - . G2! - - . D2 - - . | G2! - - . D2 - - . G2! - - . D2 - - . | G2! - - . D2 - - . G2! - - . D2 - - . | G2! - - . D2 - - . G2! - A2 - B2! - . . |
      C3! - - . G2 - - . C3! - - . G2 - - . | G2! - - . D2 - - . G2! - - . D2 - - . | D2! - - . A2 - - . D2! - - . F#2 - - . | G2! - - . D2 - - . G2! - - . . . . . |
      C3! - - . G2 - - . C3! - - . G2 - - . | G2! - - . D2 - - . G2! - - . D2 - - . | C3! - - . G2 - - . C3! - - . G2 - - . | G2! - - . D2 - - . G2! - - . A2 - B2 - | F2! - - . C3 - - . F2! - - . C3 - - . | C3! - - . G2 - - . C3! - - . G2 - - . | D2! - - . A2 - - . D2! - - . A2 - - . | D2! - - . A2 - - . D2! - E2 - F#2! - . .`) },
    { drum: 'stompFoot', at: 1, g: 1.55, pan: 0, seq: drums(rep('X...x...X...x...', 7) + 'X...x...X.......' + rep('X...x...X...x...', 7) + 'X...x...X.x.X.x.') },
    { inst: 'chop', at: 1.6, g: 1.7, pan: 0.3, seq: notes(`${rep('. . G3 . . . G3! .', 8)} ${rep('. . C4 . . . C4! .', 2)} ${rep('. . G3 . . . G3! .', 2)} ${rep('. . D4 . . . D4! .', 2)} . . G3 . . . G3! . . . G3! . . . . . ${['C4', 'G3', 'C4', 'G3', 'F3', 'C4', 'D4', 'D4'].map((n) => rep(`. . ${n} . . . ${n}! .`, 2)).join(' ')}`) },
    { drum: 'clap', at: 2, g: 1.7, pan: -0.28, seq: drums(rep('....x.......x...', 3) + '....x.....x.x.x.' + rep('....x.......x...', 3) + '....x...X.......' + rep('....x..x....x...', 7) + '....x...x.x.x.x.') },
    { inst: 'strum', at: 2, g: 0.95, pan: 0.42, seq: notes(`G2! - - - - - - - G2 - - - - - - - | G2! - - - - - - - - - - - G2, - - - | G2! - - - - - - - G2 - - - - - - - | G2! - - - - - - - - - - - - - . . | C3! - - - - - - - C3 - - - - - - - | G2! - - - - - - - G2 - - - - - - - | D3! - - - - - - - D3 - - - - - - - | G2! - - - - - - - G2! - - - . . . . | ${['C3', 'G2', 'C3', 'G2', 'F2', 'C3', 'D3', 'D3'].map((n) => `${n}! - - - - - - - ${n} - - - - - - -`).join(' ')}`) },
    { drum: 'spoons', at: 2.4, g: 2.2, pan: 0.5, seq: drums(rep('x.oox.oox.oox.oo', 16)) },
    { inst: 'fiddle', at: 3, g: 1, pan: -0.45, seq: notes(`D5! - - B4! - - A4! - /B4! - - G4! - - - - | G4! - - A4! - - B4! - D5! - - E5! - - D5! - | D5! - - B4! - - A4! - /B4! - - G4! - - - - | G4! - - E4! - - D4! - E4! - G4! - - - - - |
      E5! - - C5! - - A4! - /E5! - - C5! - - - - | D5! - - B4! - - A4! - /B4! - - G4! - - A4! - | A4+D5! - - F#4+D5! - - A4+D5! - C5! - - A4! - - F#4! - | G4+B4! - - - - - - - G4+D5! - - . . . . . |
      E5+G5! - - - - - - - G5 - E5 - C5 - - - | D5! - - - B4 - - - D5 - - - - - - - | E5! - - G5! - - A5 - G5! - - E5! - - C5 - | D5! - - B4! - - G4 - A4! - - /B4! - - - - | A4+F5! - - - - - - - F5 - - A4 - - C5 - | G4+E5! - - - - - - - E5 - - G4 - - C5 - | F#4+D5! - - - - - - - A4+D5! - - - E5 - D5 - | A4+F#5! - - - - - E5 - D5 - C5 - A4 - F#4 -`) },
    { drum: 'hey', at: 3, g: 1.4, pan: 0.2, seq: drums(rep('................', 3) + '............0...' + rep('................', 3) + '........1.......' + rep('................', 3) + '............1...' + rep('................', 3) + '............0...') },
    { inst: 'mandolin', at: 4, g: 1.15, pan: 0.45, seq: notes(`${rep('D6! D6, B5 D6, B5! B5, A5 B5, /B5! B5, G5 B5, G5! G5, D5 E5', 1)} | G5! G5, A5 G5, A5! B5, D6 B5, D6! D6, E6 D6, E6! D6, B5 D6 | ${rep('D6! D6, B5 D6, B5! B5, A5 B5, /B5! B5, G5 B5, G5! G5, D5 E5', 1)} | G5! G5, E5 G5, D5! D5, E5 D5, G5! G5, G5 G5, /B5! B5, D6 G6 |
      E6! E6, C6 E6, C6! C6, A5 C6, /E6! E6, C6 E6, C6! C6, A5 C6 | D6! D6, B5 D6, B5! B5, A5 B5, /B5! B5, G5 B5, G5! G5, A5 B5 | A5! A5, D6 A5, F#5! F#5, A5 D6, C6! C6, A5 C6, A5! A5, F#5 A5 | G5! G5, B5 G5, D6! B5, G5 B5, G6! - - . . . . . |
      E6! E6, C6 E6, G5! G5, C6 E6, /E6! E6, C6 E6, G5! G5, E5 G5 | D6! D6, B5 D6, G5! G5, B5 D6, /B5! B5, G5 B5, D5! D5, G5 B5 | E6! E6, G6 E6, C6! C6, E6 C6, G5! G5, C6 G5, E5! E5, G5 C6 | D6! D6, G6 D6, B5! B5, D6 B5, G5! G5, B5 G5, D5! D5, E5 G5 |
      F6! F6, C6 F6, A5! A5, C6 F6, /F6! F6, C6 A5, F5! F5, A5 C6 | E6! E6, C6 E6, G5! G5, C6 E6, /E6! E6, C6 G5, E5! E5, G5 C6 | D6! D6, A5 D6, F#5! F#5, A5 D6, E6! E6, D6 A5, F#5! F#5, A5 D6 | D6! D6, C6 A5, F#5! F#5, A5 C6, D6! C6, A5 F#5, E5! F#5, A5 C6`) },
  ],
};
/** What is left of it while people are still looking for you: bass walking on tiptoe, somebody tapping their foot. */
export const vamp = {
  bpm: 160, steps: 4, len: 128, layers: [
    { inst: 'bass', at: 0.1, g: 0.62, pan: 0, seq: notes('G2 - - . . . . . D2, - - . . . . . | G2 - - . . . . . A2, - Bb2 - B2 - . . | G2 - - . . . . . D2, - - . . . . . | E2 - - . . . . . D2 - - . F#2, - - . | C3 - - . . . . . G2, - - . . . . . | C3 - - . . . . . A2, - B2 - C3 - . . | G2 - - . . . . . B2, - - . . . . . | A2 - - . . . . . D2 - - . F#2, - - .') },
    { drum: 'brush', at: 0.1, g: 0.8, pan: 0.3, seq: drums('....0..o....0.o.....0..o....0.oo....0..o....0.o.....0..o....0oo.....0..o..o.0.......0..o....0.o.....0.o.....0.oo..o.0..o....0ooo') },
    { inst: 'chop', at: 0.6, g: 0.55, pan: 0.3, seq: notes(['G3', 'G3', 'G3', 'G3', 'C4', 'C4', 'G3', 'D4'].map((n) => `. . . . ${n}, . . . . . . . ${n} . . .`).join(' ')) },
    { inst: 'banjo', at: 0.6, g: 0.6, pan: -0.15, seq: notes(`${rep('.', 48)} D4 . . B3 . . A3 . /B3 . . G3 . . . . ${rep('.', 48)} F#4 . . E4 . . D4 . C4 . . A3 . . . .`) },
  ],
};

// ---------- the title ----------
/** Slow finger-picking, thumb on the beat, the tune on top taking its time. */
export const title = {
  bpm: 76, steps: 2, len: 128, layers: [
    { inst: 'guitar', at: 0, g: 1, pan: -0.08, wet: 0.5, seq: notes(`G2+D5! G3, D3 B3, G2+B4! G3, D3+A4 B3, | E2+/B4! G3, B2 E3, E2+G4! B3, B2 G3, | C3+E4! G3, E3 C4, G2+G4 C4, E3+A4 G3, | B2+/B4! G3, D3 G4, D3+A4! F#3, A3+G4 D4, |
      G2+D5! G3, D3 B3, G2+E5! G3, D3+D5 B3, | E2+B4! G3, B2 E3, E2+A4 B3, B2+G4! G3, | A2+C5! E3, G3 C4, A2+B4 E3, G3+A4! C4, | D3+G4! A3, C4 D4, D3+F#4! A3, C4 D4, |
      G2+D5! B3, D3 G3, G2+B4! B3, D3+A4 G3, | E2+/B4! G3, B2 E3, E2+G4! B3, B2+E4 G3, | C3+G4! E4, G3 C4, C3+A4 E4, G3+B4 C4, | D3+A4! F#4, A3 D4, D3+C5! F#4, A3+A4 D4, |
      B2+/B4! D4, G3 B3, E3+G4! B3, G3+E4 B3, | A2+E4! C4, E3 A3, D3+F#4! C4, A3 D4, | G2+G4! D4, B3 G3, D3 B3, G2 D4, | G2+G4 - - - . . . .`) },
    { inst: 'harmonica', at: 0, from: 128, g: 0.42, pan: 0.3, wet: 0.9, seq: notes(`D5 - - - - - - - | B4 - - - - - - - | C5 - - - - - - - | D5 - - - A4 - - - | D5 - - - E5 - - - | B4 - - - - - - - | E5 - - - - - - - | A4 - - - - - - . |
      D5 - - - - - - - | B4 - - - G4 - - - | E4 - - - - - - - | F#4 - - - A4 - - - | G4 - - - - - - - | E4 - - - F#4 - - - | G4 - - - - - - - | - - . . . . . .`) },
  ],
};

// ---------- morning edition ----------
const OOM = (b1, c, b2) => `${b1}! . ${c}, . ${b2} . ${c}, . `;
export const paper = {
  bpm: 100, steps: 4, len: 256, swing: 0.08, layers: [
    { inst: 'piano', at: 0, g: 0.78, pan: -0.15, seq: notes(`${OOM('G2', 'B3+D4', 'D2')}${OOM('G2', 'B3+D4', 'D2')}| ${OOM('G2', 'B3+D4', 'D2')}G2! . A2 . B2 . . . | ${OOM('C3', 'E3+G3+C4', 'G2')}${OOM('C3', 'E3+G3+C4', 'G2')}| ${OOM('G2', 'B3+D4', 'D2')}${OOM('G2', 'B3+D4', 'D2')}|
      ${OOM('E2', 'G#3+B3+D4', 'B2')}${OOM('E2', 'G#3+B3+D4', 'B2')}| ${OOM('A2', 'G3+C#4+E4', 'E2')}${OOM('A2', 'G3+C#4+E4', 'E2')}| ${OOM('D2', 'F#3+A3+C4', 'A2')}${OOM('D2', 'F#3+A3+C4', 'A2')}| G2! . . . . . . . . . D2 . G2! . . . |
      ${OOM('G2', 'B3+D4', 'D2')}${OOM('B2', 'B3+D4', 'D2')}| ${OOM('C3', 'E3+G3+C4', 'G2')}${OOM('C#3', 'E3+G3+Bb3', 'G2')}| ${OOM('D3', 'G3+B3+D4', 'D2')}${OOM('E2', 'G#3+B3+D4', 'B2')}| ${OOM('A2', 'G3+C#4', 'E2')}${OOM('D2', 'F#3+C4', 'A2')}|
      ${OOM('G2', 'B3+D4', 'D2')}${OOM('G2', 'B3+D4', 'D2')}| ${OOM('C3', 'E3+G3+C4', 'G2')}${OOM('C#3', 'E3+G3+Bb3', 'G2')}| ${OOM('D3', 'G3+B3', 'D2')}${OOM('D2', 'F#3+C4', 'A2')}| G2! . . . . . . . . . D2 . G2! . . .`) },
    { inst: 'piano', at: 0, g: 1, pan: 0.2, seq: notes(`D5! . B4 D5 . B4 A4! . /B4! - G4 . D4 E4 G4 . | /B4! . A4 B4 . A4 G4! . E4 - D4 - . . D4 D#4 | E4! C5 . E5! - C5 A4 . /E5! - C5 . G4 A4 C5 . | /B4! - D5 . B4 G4 . D4 G4! - - . . . . . |
      G#4! . B4 D5! - B4 G#4 . E5! - D5 B4 - G#4 B4 . | A4! . C#5 E5! - C#5 A4 . G5! - E5 C#5 - A4 G4 . | F#4! . A4 C5! - A4 F#4 . D5! - C5 A4 - F#4 D4 . | G5! - . . D5 D5 E5! - D5 - . . F#5! . G5! . |
      D5+G5! . B4 D5 . B4 A4 A#4 B4! . D5 G5! - D5 B4 . | C5+E5! . G4 C5 . E5 G5 . E5+Bb4! - G4 . Bb4 C#5 E5 . | D5+G5! - B4 D5 - G5 B5 . B4+D5! - G#4 B4 - D5 E5 . | C#5+E5! - A4 C#5 - E5 G5! . F#5! - D5 C5 - A4 F#4 . |
      D5! . B4 D5 . B4 A4! . /B4! - G4 . D4 E4 G4 . | E5! . C5 E5 . G5! - E5 E5+Bb4! - G4 . Bb4 C#5 E5 . | D5! . G5 B5! - G5 D5 . C5! - A4 F#4 - D4 F#4 . | G4+B4+G5! - . . D5 D5 E5! - D5 - . . F#5! . G4+B4+G5! .`) },
    { drum: 'brush', at: 0, g: 0.5, pan: 0.35, seq: drums(rep('..o...o...o...o.', 7) + '................' + rep('..o...o...o...o.', 7) + '................') },
    { drum: 'block', at: 0, g: 0.45, pan: -0.4, seq: drums('0...1...0..01...' + rep('0...1...0..01...', 6) + '0...00.0..1.1...' + rep('0...1...0..01...', 7) + '0...00.0..1.1...') },
  ],
};

// ---------- over somebody's television ----------
export const mounted = {
  bpm: 58, steps: 2, len: 128, layers: [
    { inst: 'harmonica', at: 0, g: 0.9, pan: 0.12, wet: 0.7, seq: notes(`. . D5! - - - B4 A4 | /Bb4! - - - G4 - - - | - . . . . . D4 F4 | G4! - - - - - . . | . . D5! - - - F5 D5 | C5! - - Bb4 G4 - - - | - . . . . . . . | . . . . . . . . |
      . . G4 A4 Bb4! - - C5 | D5! - - - - - Bb4 G4 | F4! - - - D4 - - - | - . . . . . . . | . . D5! - - - B4 A4 | /Bb4 - - A4 G4! - - - | - - - . . . . . | . . . . . . . .`) },
    { inst: 'guitar', at: 0, g: 0.5, pan: -0.3, wet: 0.5, seq: notes(`G2 - - - - - - - | Eb3+G3 - - - - - - - | G2 - - - D3+G3, - - - | G2 - - - - - - - | Bb2+F3 - - - - - - - | C3+Eb3 - - - G2 - - - | - - - - . . . . | D3+A3, - - - - - - - |
      Eb3+G3 - - - - - - - | Bb2+D3 - - - - - - - | F2+C3 - - - - - - - | D3+F#3, - - - - - - - | G2 - - - - - - - | C3+Eb3 - - - - - - - | G2+D3+G3 - - - - - - - | - - - - . . . .`) },
  ],
};

// ---------- antlers ----------
/** The same tune with its hackles up: low brass, big drums, G minor. */
export const fight = {
  bpm: 100, steps: 4, len: 64, layers: [
    { drum: 'taiko', at: 0, g: 1, pan: 0, seq: drums('0.....1.0..1..2.0.....1.0..1.2.10.....1.0..1..2.0..1..1.0.1.0121') },
    { drum: 'taiko', at: 1, g: 0.6, pan: -0.4, seq: drums('..3...3...3.4..3..3...3...3.4.33..3...3...3.4..3..3..43.3.3.3434') },
    { drum: 'taiko', at: 0, g: 0.32, pan: 0.45, seq: drums('....5.......5.6.....5.......5.6.....5.......5.6.....5...5.5.5656') },
    { inst: 'stab', at: 1, g: 1.1, pan: 0.1, seq: notes('D3! - . Bb2! - . A2! - /Bb2! - . G2! - - . . | . . . . . . . . . . G2 - Bb2 - C3 - | D3! - . Bb2! - . A2! - /Bb2! - . G2! - - . . | F2! - . Eb2! - . F2! - G2! - - - - - . .') },
    { inst: 'stab', at: 2, g: 0.7, pan: -0.25, seq: notes('G3+D4! - . G3+Bb3! - . F3+A3! - G3+Bb3! - . D3+G3! - - . . | . . . . . . . . . . D3+G3 - G3+Bb3 - A3+C4 - | G3+D4! - . G3+Bb3! - . F3+A3! - G3+Bb3! - . D3+G3! - - . . | F3+C4! - . Eb3+Bb3! - . F3+C4! - G3+D4! - - - - - . .') },
    { inst: 'brass', at: 0, g: 1.2, pan: 0, seq: notes(`G1 ${rep('-', 30)} . G1 ${rep('-', 14)} . F1 ${rep('-', 6)} . G1 ${rep('-', 6)} .`) },
    { inst: 'fiddle', at: 2, g: 0.85, pan: 0.5, seq: notes(rep('G4! G4, Bb4 G4, A4! G4, Bb4 G4, C5! G4, Bb4 G4, A4! G4, F4 A4', 4)) },
  ],
};
/** Two bulls, one meadow, a jaw harp. */
export const stare = { bpm: 66, steps: 4, len: 64, layers: [
  { inst: 'jaw', at: 0, g: 0.9, pan: -0.2, wet: 0.5, seq: notes('G2! - - - - - - - - - - - - - G2 - | G2! - - - - - - - - - - - . . . . | G2! - - - - - G2 - - - - - - - G2, - | G2! - - - - - - - - - - - . . . .') },
  { drum: 'taiko', at: 0, g: 0.35, pan: 0.4, seq: drums('........5...............5.6.............5...............5.5.6...') },
  { inst: 'harmonica', at: 0, g: 0.55, pan: 0.35, wet: 1, seq: notes(`${rep('.', 20)} D5! - - - Bb4 - A4 - /Bb4! - - - | - - - - - - - - . . . . . . . . | G4 - - - - - - - - - - - . . . .`) },
] };

// ---------- romance ----------
// The dance is eighteen beats: four to find your places, fourteen that count. The harmony leans on the dominant until the very last one,
// so the chord everybody has been waiting for only comes if she says yes (see STINGS.yes).
const EP = (a, b = a) => `${a}! - - - - - . ${b}, - - - . . . ${b}, -`;
export const court = {
  bpm: 84, steps: 4, len: 128, swing: 0.12, layers: [
    { inst: 'epiano', at: 0, g: 1, pan: -0.15, wet: 0.4, seq: notes(`G3+C4+E4+B4! - - - - - . . F#3+C4+E4+B4! - - - F#3+C4+Eb4+A4! - - - | ${EP('F#3+B3+D4+A4')} | F#3+A3+D4! - - - - - . . G#3+D4+F4+B4! - - - - - . . | ${EP('G3+C4+E4+B4')} | F#3+C4+E4+B4! - - - - - . . F#3+C4+Eb4+A4! - - - - - - - |
      ${EP('F#3+B3+D4+A4')} | ${EP('G3+B3+D4+E4')} | ${EP('F#3+B3+D4+A4')}`) },
    { inst: 'fretless', at: 0, g: 0.9, pan: 0, seq: notes('/A2! - - - - - A2 - /D3! - - - D2 - F#2 - | /G2! - - - - - . G2 - . D2 - . F#2 - . | /B2! - - - - - B2 - /E2! - - - G#2 - B2 - | /A2! - - - - - . A2 - . E2 - . G2 - . | /D2! - - - - - D2 - /D3! - - - A2 - F#2 - | /G2! - - - - - . G2 - . D2 - . G2 - . | /E2! - - - - - . E2 - . B2 - . E2 - . | /G2! - - - - - - - - - - - . . . .') },
    { drum: 'snap', at: 0, g: 1, pan: 0.35, seq: drums('....X.......X...'.repeat(8)) }, { drum: 'brush', at: 0, g: 0.7, pan: 0.25, seq: drums('........0.0.0000' + 'o.o.0.o.o.oo0.o.'.repeat(7)) }, { drum: 'stompFoot', at: 0, g: 0.34, pan: 0, seq: drums('................' + 'X......x..x.....'.repeat(7)) },
    { inst: 'croon', at: 0, g: 0.95, pan: 0.12, wet: 0.5, seq: notes(`. . . . . . . . . . . . A3 - C4 - | D4! - - - - - B3 - A3 - - - . . . . | /B3! - - - - - . . G#3! - - - - - . . | E4! - - - - - D4 - C4 - - - . . . . | E4! - - - - - Eb4 - - - - - - - . . | D4! - - - - - B3 - A3 - - - . . . . | /B3! - - - - - - - G3 - - - . . . . | B3! - - - - - - - - - - - . . . .`) },
    { inst: 'fiddle', at: 0, g: 0.42, pan: -0.5, wet: 0.7, seq: notes(`G5 - - - - - - - F#5 - - - - - - . | F#5 ${rep('-', 14)} . D5 - - - - - - - F5 - - - - - - . | E5 ${rep('-', 14)} . | E5 - - - - - - - Eb5 - - - - - - . | D5 ${rep('-', 14)} . | E5 ${rep('-', 14)} . | D5 ${rep('-', 14)} .`) },
  ],
};

// ---------- now and then ----------
/** Half-thoughts for walking about: [instrument, text, bpm]. Always one at a time, always leaving room for the birds. */
export const SCRAPS = {
  0: [['guitar', 'D4 - - B3 A3 - /B3 - G3 - - - D3+G2 - - -', 72], ['guitar', 'G3 B3 D4 - E4 - D4 - - - - -', 66], ['guitar', 'E3 G3 B3 - A3 - G3 - - - E2+E3 - - -', 66], ['harmonica', 'B4 - - A4 G4 - - - - - - -', 72], ['guitar', 'C3+G3 - E4 - D4 - C4 - /B3 - - - G2+D3 - - -', 70]],
  1: [['box', 'D5 - - B4 A4 - /B4 - G4 - - - - -', 60], ['piano', 'G5 - - - D5 - - - B4 - - - - - - -', 54], ['box', 'B5 - G5 - E5 - - - D5 - - - -', 58], ['piano', 'E4+B4 - - - - - D4+A4 - - - - - - -', 50]],
  2: [['mandolin', 'D5 - B4 A4 /B4 - G4 - - - D5 G5 - - -', 92], ['guitar', 'G3 B3 D4 G4 - F#4 E4 - D4 - - -', 88], ['box', 'G5 A5 B5 - D6 - B5 - - - -', 84], ['mandolin', 'C5 E5 D5 - B4 - G4 - - - -', 88]],
  3: [['guitar', 'G3+B3 - - A3 G3 - E3 - D3 - - - G2 - - -', 80], ['harmonica', 'D4 G4 - - B4 - A4 - G4 - - - -', 76], ['guitar', 'D4 - - B3 A3 - /B3 - G3 - D3 - G2 - - -', 84], ['banjo', 'G3 . B3 . D4 . . E4 D4 . . . B3 . G3 .', 100]],
};
/** Tiptoe: each of your own hoofbeats plays the next note, as long as he has not seen you. */
export const TIPTOE = [43, 46, 48, 49, 50, 49, 48, 46, 43, 46, 50, 53, 55, 53, 50, 46].map((m) => m + 12);

// ---------- one-liners ----------
/** Short tunes for moments. over: true = plays on top of whatever is going on; otherwise the band makes room for it. k = follows the band's key. */
const st = (bpm, layers, o = {}) => { const L = layers.map(([who, text, g = 1, pan = 0, wet = 0.2]) => (who[0] === '#' ? { drum: who.slice(1), at: 0, g, pan, wet, seq: drums(text) } : { inst: who, at: 0, g, pan, wet, seq: notes(text) })); return { bpm, steps: 4, once: true, len: Math.max(...L.map((l) => l.seq.length)), layers: L, ...o }; };
export const STINGS = {
  // how a breakdown ends
  button: st(160, [['strum', 'G2! - - - . .', 0.9, 0.2], ['bass', 'G2! - - . . .', 1], ['banjo', 'G3+D4+G4! - - - . .', 0.8, -0.1], ['#stompFoot', 'X.....'], ['#clap', 'x.....', 0.8]], { k: 1, over: true }),
  grun: st(160, [['guitar', 'G2! - A2 - /B2! - D3 - E3! - D3 - G3! - - - - - . .', 1, 0.15], ['bass', 'G2! - - . D2 - - . G2! - - . G2! - - - . . . .', 0.9], ['banjo', '. . . . . . . . . . . . G3+B3+D4+G4! - - - - - . .', 0.8, -0.15], ['#stompFoot', 'X...x...x...X.......', 0.9]], { k: 1, over: true }),
  shave: st(160, [['banjo', 'G4! - - - D4 - D4 - E4! - - - D4! - - - . . . . . . . . . . . .', 1, -0.1], ['chop', 'G3! . . . G3 . G3 . C4! . . . G3! . . . . . . . . . . . . . . .', 0.7, 0.25], ['bass', 'G2! - - - . . . . C3! - - - G2! - - - . . . . . . . . . . . .', 0.9], ['#stompFoot', '....................X...X...'], ['#spoons', '....................x...x...']], { k: 1, over: true }),
  tag: st(160, [['fiddle', 'D5! - B4 - A4! - /B4 - G4+B4! - - - - - . . . .', 0.9, -0.2, 0.3], ['strum', 'G2! - - - - - - - G2! - - - - - . . . .', 0.9, 0.2], ['bass', 'G2! - - . D2 - - . G2! - - - - - . . . .', 0.9], ['#stompFoot', 'X...x...X.........', 0.9]], { k: 1, over: true }),
  stroll: st(160, [['bass', 'G2! - F#2 - F2! - E2 - D2! - - - G1! - - - - - . .', 1], ['banjo', '. . . . . . . . . . . . G3+D4+G4! - - - - - . .', 0.8, -0.1], ['#spoons', 'x...x...x...x.......', 0.9, 0.3]], { k: 1, over: true }),
  sad: st(108, [['banjo', '/Bb3! - - . A3! - - - - - . .', 0.8, -0.1], ['pizz', 'G2 - - . D2! - - - - - . .', 0.9]], { k: 1 }),
  // good news
  record: st(160, [['banjo', 'D4! G4 B4 D5 G5! - - - - - . . . . . . . . . .', 1, -0.1], ['mandolin', '. . . . D6! D6 B5 D6 G6! G6 D6 G6 B6! - - - . . . .', 0.9, 0.35], ['strum', '. . . . C3! - - - D3! - - - G2! - - - - - - -', 1, 0.2], ['bass', '. . . . C3! - - . D3! - - . G2! - - - - - . .', 1], ['fiddle', '. . . . E5+G5! - - - F#5+A5! - - - G5+B5! - - - - - . .', 0.9, -0.35], ['#stompFoot', '....X...X...X.......'], ['#crash', '............x.......', 0.7], ['#hey', '............0.......', 0.8]], { k: 1 }),
  level: st(132, [['strum', 'C3! - - - G2! - - - - - - - . . . .', 0.9, -0.15, 0.4], ['fiddle', 'E5! - G5 - D5! - - - - - - - . . . .', 0.8, 0.3, 0.5], ['box', '. . . . G5 B5 D6 G6! - - - - . . . .', 0.8, 0.1, 0.6], ['bass', 'C3! - - . G2! - - - - - . . . . . .', 0.9], ['#tamb', 'x...x...........', 0.8]]),
  cards: st(96, [['box', 'G5 - D5 - B5 - - - A5 - - - - - . .', 0.5, 0.1, 0.8], ['guitar', 'G2+D3 - - - - - - - - - - - - - . .', 0.5, -0.2, 0.5]], { over: true }),
  perk: st(144, [['banjo', '/D4! - B3 D4 G4! - - - - - . .', 0.9, -0.1], ['#spoons', 'x.xxx.......', 0.8, 0.3], ['bass', '. . . . G2! - - - - . . .', 0.8]]),
  objective: st(120, [['box', 'D5! - G5! - - - - - . .', 0.8, 0.1, 0.5], ['guitar', 'G2+B3 - D3+D4 - G3+G4! - - - . .', 0.7, -0.2, 0.4]], { over: true }),
  territory: st(112, [['stab', 'G2+D3! . . G2+D3 G2+D3! . . . C3+G3! . . . G2+D3+B3! - - - - - . .', 0.9, -0.1, 0.5], ['brass', '. . . . . . . . . . . . G2+D3+G3 - - - - - . .', 0.7, 0.1, 0.5], ['fiddle', '. . . . . . . . E4+G4! - - - D4+B4! - - - - - . .', 0.8, 0.35, 0.4], ['#taiko', '0..34...0.340.......', 0.7], ['#crash', '............x.......', 0.8]]),
  avenged: st(84, [['brass', 'G2+D3! - - - - - - - C3+G3! - - - - - - - G2+D3! - - - - - - - - - . .', 0.8, -0.1, 0.6], ['harmonica', 'D5! - - - B4 - A4 - /B4! - - - - - A4 - G4! - - - - - - - - - . .', 0.9, 0.2, 0.9], ['fiddle', 'B4 - - - - - - - E5 - - - - - - - D5 - - - - - - - - - . .', 0.6, -0.35, 0.8], ['#taiko', '0.......0.......0...........', 0.6]]),
  born: st(72, [['box', 'G5 - B5 D6 - B5 G5! - - E5 - D5 - G5! - - - - - - - - . .', 0.9, 0.05, 0.9], ['croon', 'G3 - - - - - A3 - - - B3 - - - - - - - - - . . . .', 0.55, -0.2, 0.7], ['guitar', 'G2+D3 - - - - - C3+G3 - - - - - - G2+D3+B3 - - - - - - - - . .', 0.6, -0.2, 0.6]]),
  yes: st(84, [['epiano', 'F#3+B3+D4+A4! - - - - - - - - - - - - - - - . .', 1.1, -0.1, 0.6], ['fretless', '/G2! - - - - - - - - - - - - - - - . .', 0.9], ['croon', '/D4! - - - - - - - - - - - - - . . . .', 1, 0.1, 0.7], ['box', 'G4 A4 B4 D5 E5 G5 A5 B5 D6 E6 G6! - - - - - - .', 0.8, 0.3, 0.9], ['fiddle', 'D5 - - - - - - - - - - - - - - - . .', 0.5, -0.4, 0.8]]),
  no: st(84, [['epiano', 'F3+B3+C#4+G4! - - - . . . . . . . .', 1, -0.1, 0.4], ['fretless', '/Bb2! - - - - - Eb2! - - - - - . .', 1], ['croon', 'D4! - Db4 - - - - . . . . .', 1, 0.1, 0.5], ['#snap', '........x...', 1, 0.3]]),
  join: st(80, [['guitar', 'C3+G3+E4 - - - - - D3+A3+D4 - - - G2+D3+G4! - - - - - - - . .', 0.8, -0.2, 0.6], ['harmonica', 'E5 - - G5 - - F#5 - - - G5! - - - - - - - . . . .', 0.7, 0.2, 0.9]]),
  /** Three darts. */
  nap: st(66, [['box', 'D5! - - B4 A4 - /B4 - G4 - - - - - - - . .', 0.8, 0.05, 1], ['croon', '. . . . . . . . G3 - D3 - - - - - - .', 0.5, -0.1, 0.8]], { over: true }),
  // the day
  dusk: st(60, [['guitar', 'G2+D5 - - B4 - - A4 - - G4 - - E3+B3 - - - - - - - . .', 0.8, -0.1, 0.8], ['harmonica', '. . . . . . . . . . . . D5 - - - - - - - - - . .', 0.5, 0.25, 1]], { over: true }),
  clear: st(152, [['guitar', 'G2! - A2 - /B2! - D3 - E3! - D3 - G3! - - - - - . .', 1, 0.15], ['strum', '. . . . . . . . . . . . G2! - - - - - - -', 1, -0.2], ['fiddle', 'D5! - B4 - D5! - E5 - G5! - A5 - B5! - - - - - . .', 0.9, -0.35, 0.3], ['#stompFoot', 'X...x...X...X.......'], ['#clap', '....x...x...x.......'], ['#hey', '............1.......']]),
  perfect: st(152, [['strum', 'C3! - - - C3! - - - D3! - - - D3! - - - G2! - - - - - - -', 1, -0.2], ['fiddle', 'E5! - G5 - C6! - G5 - F#5! - A5 - D6! - A5 - B5+G5! - - - - - . .', 0.9, -0.35, 0.3], ['stab', 'C3! . . . C3! . . . D3! . . . D3! . . . G2+B2+D3! - - - - . . .', 0.8, 0.2], ['#stompFoot', 'X...X...X...X...X.......'], ['#clap', '..x...x...x...x.x.......'], ['#crash', 'x...............x.......', 0.8], ['#hey', '................0.......']]),
  // bad news
  boss: st(66, [['brass', 'G1+G2! - - - - - . . Bb1+Bb2! - - . A1+A2! - - - - - - - . .', 1, 0, 0.6], ['#taiko', '0.......0...0.......', 1], ['fiddle', 'G4+Ab4 - - - - - - - - - - - - - - - - . . .', 0.4, 0.4, 0.7]]),
  backup: st(120, [['stab', 'G2! . G2 . Bb2! . C3 . D3! - - - . .', 0.9, -0.1, 0.3], ['#taiko', '0.3.0.3.0.....', 0.7]]),
  fanfare: st(116, [['stab', 'G3+D4! . D3+B3 D3+B3 G3+D4! . . . E3+C4! . . . D3+G3+B3! - - - - - . .', 1, 0.1, 0.4], ['brass', '. . . . . . . . . . . . G2+G3 - - - - - . .', 0.8, -0.1, 0.4], ['fiddle', 'D5! - B4 B4 D5! - - - E5! - G5 - B5! - - - - - . .', 0.8, 0.4, 0.3], ['#taiko', '0.340...0.340.......', 0.9], ['#crash', '............x.......', 1]]),
  whoops: st(100, [['slide', 'Bb3! - - A3! - - Ab3! - - - - - - - . .', 1.1, 0.1, 0.4], ['bass', 'G2 - - F#2 - - F2 - - - - . . . . .', 0.8]]),
  lost: st(56, [['harmonica', 'D5! - - - Bb4 - A4 - G4! - - - - - - - . .', 0.8, 0.1, 1], ['guitar', 'G2+D3 - - - Eb3+G3 - - - G2+D3 - - - - - - - . .', 0.6, -0.2, 0.8]]),
  goose: st(66, [['jaw', 'G2! - - - - - G2 - - - - - . . . .', 0.9, -0.15, 0.5], ['harmonica', '. . . . G5! - D5 - Eb5 - D5 - - - - .', 0.7, 0.25, 1], ['box', '. . . . . . . . . . . . . . G4! -', 0.6, 0, 1], ['#block', '............0...', 0.6, 0.4]], { over: true }),
  goosed: st(66, [['jaw', 'G2! - - - - - G2 - G2 - - - . . . .', 0.9, -0.15, 0.5], ['harmonica', '. . . . G5! - D5 - E5 - D5 - B4! - - .', 0.7, 0.25, 1], ['strum', '. . . . . . . . . . . . G2! - - -', 0.7, -0.2]], { over: true }),
  sprung: st(200, [['jaw', '/G2! - - - - -', 1.2, 0, 0.3], ['banjo', 'F#4! F4 E4 Eb4 D4 .', 0.8, -0.1]], { over: true }),
  noticed: st(140, [['fiddle', 'Ab4+A4! - - - . .', 0.55, -0.2, 0.3], ['pizz', 'G2+Ab2! - - - . .', 0.9]], { over: true }),
};
