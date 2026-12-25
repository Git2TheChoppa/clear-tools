// Faces: expressions as sets of muscle values, plus the things faces do on their own (blinking, talking, chewing).
import { clamp, lerp, smooth } from '../../core/math.js';

const { sin, max } = Math;
/** Anything not listed goes to its resting value. lidU / lidD: 1 = open as usual, 0 = shut, above 1 = staring. */
export const FACES = {
  neutral: {}, content: { smile: 0.45, lidU: 0.86, lidD: 0.9, brow: 0.1 },
  happy: { smile: 0.95, wide: 0.7, sneer: 0.3, jaw: 0.1, lidU: 0.92, lidD: 0.62, brow: 0.35 }, grin: { smile: 1, wide: 1, sneer: 0.75, jaw: 0.14, lidU: 1.12, lidD: 0.7, brow: 0.7 },
  bliss: { smile: 0.8, lidU: 0.22, lidD: 0.75, brow: 0.45 }, duck: { pout: 1.1, lidU: 0.7, lidD: 0.8, brow: 0.55, smile: -0.1 },
  scream: { jaw: 1.08, wide: 0.45, sneer: 0.85, brow: 0.85, worry: 1, lidU: 1.45, lidD: 1.25, smile: -0.3 }, shock: { jaw: 0.42, brow: 1.1, lidU: 1.6, lidD: 1.35, worry: 0.35, smile: -0.15, pout: 0.15 }, gape: { jaw: 0.6, brow: 1, lidU: 1.45, lidD: 1.2, smile: 0.1 },
  fear: { jaw: 0.16, wide: 0.75, sneer: 0.55, brow: 0.7, worry: 1.2, lidU: 1.45, lidD: 1.2, smile: -0.7 }, worried: { brow: 0.35, worry: 0.9, smile: -0.4, lidU: 1.1, pout: 0.1 },
  pain: { jaw: 0.2, wide: 0.85, sneer: 1.1, brow: -0.7, worry: 0.9, lidU: 0.12, lidD: 0.15, smile: -0.45, puff: 0.1 }, groan: { jaw: 0.3, wide: 0.3, sneer: 0.55, brow: -0.35, worry: 1, lidU: 0.55, lidD: 0.6, smile: -0.5 },
  angry: { brow: -1, sneer: 0.7, wide: 0.5, jaw: 0.22, lidU: 0.9, lidD: 0.75, smile: -0.4 }, shout: { jaw: 0.85, brow: -0.7, sneer: 0.8, wide: 0.5, lidU: 1, lidD: 0.7, smile: -0.2 },
  focus: { brow: -0.55, lidU: 0.72, lidD: 0.6, pout: 0.15, smile: -0.15 }, squint: { brow: -0.7, lidU: 0.45, lidD: 0.35, sneer: 0.45, wide: 0.35, smile: -0.1 }, puzzled: { brow: 0.15, worry: 0.7, pout: 0.5, smile: -0.35, lidU: 0.85 },
  whistle: { pout: 1.35, puff: 0.28, brow: 0.6, lidU: 0.95, jaw: 0.05 }, blow: { puff: 1.15, pout: 1.1, brow: 0.4, lidU: 0.6, lidD: 0.7 }, sleep: { lidU: 0, lidD: 0.9, brow: 0.1, jaw: 0.12 }, dazed: { lidU: 0.55, lidD: 0.85, brow: 0.5, worry: 0.5, jaw: 0.14, smile: 0.1 }, relief: { smile: 0.5, lidU: 0.15, lidD: 0.8, brow: 0.5, worry: 0.3, jaw: 0.12 },
};
const MUSCLES = ['jaw', 'wide', 'smile', 'sneer', 'pout', 'puff', 'brow', 'worry', 'lidU', 'lidD'];
const REST = { lidU: 1, lidD: 1 };
/** Move the face k of the way (0..1) from what it is doing to an expression. */
export function express(c, name, k = 1) { const f = FACES[name]; for (const m of MUSCLES) c[m] = lerp(c[m], f[m] ?? REST[m] ?? 0, k); }

/** Jaw going round on something. */
export function chew(c, t, k = 1) { const w = t * 10.5; c.jaw = lerp(c.jaw, 0.1 + 0.09 * sin(w), k); c.puff = lerp(c.puff, 0.38 + 0.12 * sin(w * 0.5), k); c.wide = lerp(c.wide, 0.12 * sin(w + 1), k); c.pout = lerp(c.pout, 0.2, k); }
/** Words. loud 0 mutter .. 1 shout. */
export function speak(c, t, loud) { const a = 0.5 + 0.5 * sin(t * 17.3) * sin(t * 5.1 + 1), b = 0.5 + 0.5 * sin(t * 11.7 + 2); c.jaw = max(c.jaw * 0.6, (0.12 + 0.55 * loud) * a + 0.03); c.wide = lerp(c.wide, b * 0.7, 0.7); c.pout = lerp(c.pout, (1 - b) * 0.55, 0.7); c.sneer = max(c.sneer, 0.45 * loud * a); c.brow += (0.2 + 0.3 * loud) * sin(t * 2.3); }

export class Blink {
  constructor(seed) { this.t = 1 + seed * 3; this.n = seed * 100; }
  /** 0 open .. 1 shut. */
  step(dt) { this.t -= dt; if (this.t < -0.2) { this.n = (this.n * 1.37 + 0.61) % 7; this.t = this.n < 1 ? 0.12 : 1.4 + this.n * 0.55; } return this.t < 0 ? clamp(1 - Math.abs(this.t + 0.09) / 0.09) : 0; }
}
/** 0..1 bump: up between a and b, down between c and d. */
export const hump = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
