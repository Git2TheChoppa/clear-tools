// Gary. Worst shot in the county, best sandwich. He comes back every season with more of himself in plaster, and he never holds it against you.
import { dist2 } from '../../../core/math.js';
import { hold } from '../moves.js';
import { stroll } from '../calm.js';
import { alarm } from '../hunt.js';

const visits = (a) => (typeof a.opts.returning === 'number' ? a.opts.returning : 0);

/** Lunch. Nothing outside the sandwich exists. */
function* lunch(a) {
  const { H } = a, G = H.G, R = G.rng, P = G.player; if (G.props.list?.some((t) => t.kind === 'log' && dist2(t.x, t.z, a.pos.x, a.pos.z) < 1)) { a.bench(true); a.act = 'sit'; yield* hold(0.3); } a.act = 'sandwich'; a.focus = 0.35; let say = 3.2, close = 0, asked = 0;
  for (;;) {
    const dt = yield; if ((say -= dt) < 0) say = H.speech.line(a, 'idle', 'mutter') ? R.range(6, 9) : 0.5;
    // You have walked right up and are breathing on him. It takes him a while.
    close = a.dist < 3.6 && !P.charging && !P.winding ? close + dt : 0; if (close > 1.8 && asked < 3) { asked++; close = 0; say = 5; H.speech.say(a, NEAR[asked - 1], 'aside'); }
    if (asked === 3 && close > 2.4) { asked++; a.turnTo = null; a.look = 'player'; yield* hold(1.1); a.act = 'freeze'; H.speech.line(a, 'freeze', 'aside'); yield* hold(3); a.act = 'sandwich'; a.look = null; }
  }
}
const NEAR = ['Something smells like a wet carpet.', 'Phil, if that is you, get your own sandwich.', 'You breathe very loud, Phil.'];

/** Old friends by now: he knows how this ends, and he would like to get it over with. */
function* greet(a) { const { H } = a; a.face = 'player'; a.look = 'player'; a.act = 'wave'; H.speech.line(a, 'wave', 'talk'); yield* hold(2); a.act = 'freeze'; H.speech.line(a, 'brace', 'talk', { delay: 0.6 }); yield* hold(5, () => a.dist > 40); a.act = null; }

export const type = {
  social: true, nerve: 0.75, aim: 0.13, react: { freeze: 4, cower: 2.5, run: 2, throw: 1.4 }, snap: 1, menu: [['sandwich', 4], ['mutter', 2], ['map', 1.5], ['phone', 1.5], ['boot', 0.7]],
  *calm(a) { if (a.oblivious) return void (yield* lunch(a)); if (a.opts.activity === 'sandwich' && !a.ate) { a.ate = true; yield* hold(a.H.G.rng.range(4, 9)); } yield* stroll(a); },
  *alarm(a) { if (visits(a) >= 3 && !a.greeted) { a.greeted = true; yield* greet(a); } yield* alarm(a); },
  /** The gun surprises him every time. */
  fired(a) { const { H } = a, R = H.G.rng; if (R.chance(0.35)) H.speech.line(a, 'recoil', 'talk', { delay: 0.4 }); if (R.chance(0.3)) { a.gun = H.gear.toss('rifle', { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z }, { x: R.range(-1.5, 1.5), y: 2, z: R.range(-1.5, 1.5) }); a.disarm(); H.speech.line(a, 'fumble', 'talk', { delay: 0.8 }); } },
  /** The sandwich goes its own way. The finished model sees to that by itself. */
  hit(a) { if (a.model.hat === undefined && (a.act === 'sandwich' || a.act === 'freeze' || a.oblivious)) a.H.gear.shed(a, 'sandwich', 1.1); },
};
