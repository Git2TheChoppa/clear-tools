// From "huh?" to "it was a bush": what people do once they suspect, know, lose you, watch a friend leave the ground, or have had enough.
import { yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';
import { PULLOFFS } from '../../world/layout.js';
import { HUH } from './perception.js';
import { hold, act, walkTo, scan, isTree } from './moves.js';
import { brush } from './calm.js';
import { SEEN } from './shooting.js';
import { RATINGS } from './words.js';

const P = (a) => a.H.G.player;
export function* huh(a) {
  const { H } = a, R = H.G.rng; a.huhT = 7; a.face = 'clue'; a.look = a.clue; a.idle = null; H.speech.line(a, 'huh', 'talk'); yield* hold(R.range(1, 1.5)); if (a.armed && a.nerve > 0.2) a.act = 'aim';
  yield* hold(R.range(0.8, 1.6), () => a.detect < 0.03); a.act = null;
  if (a.detect > HUH && a.nerve > 0.15 && !a.trip) return void a.go('search'); yield* scan(a, 1.4); if (a.detect < HUH) H.speech.line(a, 'nothing', 'mutter', { prio: 30 }); a.huhT = 5;
}

/** Go and look. If there is only a suspiciously warm tree there, walk past it. */
export function* search(a) {
  const { H } = a, G = H.G, R = G.rng; for (let i = 0; i < 2; i++) {
    a.gait = a.dist < 40 ? 'sneak' : null; const p = H.nav.spot(a.clue.x + R.range(-3, 3), a.clue.z + R.range(-3, 3), 5); yield* walkTo(a, p.x, p.z, 1.7, { near: 2.5, max: 14, stop: () => a.detect < 0.03 || (isTree(G) && a.dist < 9) }); a.gait = null;
    if (isTree(G) && a.dist < 26) return void (yield* brush(a)); yield* scan(a, R.range(1.6, 2.6)); if (a.detect < 0.05) break;
  }
  H.speech.line(a, 'nothing', 'talk'); a.detect = Math.min(a.detect, 0.1); a.huhT = 6; yield* hold(0.8);
}

/** They know. Get a clear view, line you up, shoot, fumble, shuffle, repeat. */
export function* alarm(a) {
  const { H, type: T } = a, G = H.G, R = G.rng, [close, far] = T.range || [7, 98]; const coming = () => ((a.pos.x - P(a).pos.x) * P(a).vel.x + (a.pos.z - P(a).pos.z) * P(a).vel.z) / (a.dist || 1) > 4;
  if (!a.startled) { a.startled = true; a.face = 'player'; a.look = 'player'; a.act = T.startle || R.pick(['point', 'freeze']); yield* hold(R.range(0.3, 0.55)); a.act = null; }
  for (;;) {
    if (a.nerve <= 0) return void a.go('flee');
    if (T.chore) yield* T.chore(a);
    if (!a.armed) yield* bareHands(a);
    else if (P(a).locked) yield* gawk(a);
    else if (a.sight < SEEN) yield* seek(a);
    else if (a.dist > far) yield* walkTo(a, P(a).pos.x, P(a).pos.z, 2.9, { near: far * 0.8, max: 2, stop: () => a.sight < 0.2 || a.dist < far * 0.85 });
    else if (a.dist < close) yield* backOff(a, 1.3);
    else {
      const r = yield* H.guns.shot(a);
      if (r === 'fired') { T.fired?.(a); yield* H.guns.reload(a); if (a.armed && a.dist > (H.guns.weak() ? 25 : 40) && !coming() && R.chance(0.7)) yield* advance(a, R.range(1.2, 2.4)); else if (a.armed && R.chance(0.45)) yield* shift(a, R.range(0.7, 1.4)); } else if (r === 'busy' || r === 'blocked') yield* shift(a, R.range(0.7, 1.4)); else yield* hold(0.1);
    }
  }
}
/** Sidestep, still facing you. */
export function* shift(a, secs) { const p = P(a), y = yawTo(a.pos.x, a.pos.z, p.pos.x, p.pos.z) + (Math.PI / 2) * a.side; a.side *= a.H.G.rng.chance(0.3) ? -1 : 1; a.face = 'player'; a.setGoal(a.pos.x + fwdX(y) * 5, a.pos.z + fwdZ(y) * 5, 1.7, 0.4); yield* hold(secs); a.goal = null; }
/** Closer, at a crouch, a little to one side. */
export function* advance(a, secs) { const p = P(a), y = yawTo(a.pos.x, a.pos.z, p.pos.x, p.pos.z) + a.side * 0.35; a.face = null; a.setGoal(a.pos.x + fwdX(y) * 14, a.pos.z + fwdZ(y) * 14, 3, 0.5); yield* hold(secs, () => a.dist < 30 || a.sight < 0.15); a.goal = null; }
/** Too close for comfort. */
export function* backOff(a, secs) { const p = P(a), y = yawTo(p.pos.x, p.pos.z, a.pos.x, a.pos.z) + a.side * 0.3; a.face = 'player'; a.setGoal(a.pos.x + fwdX(y) * 6, a.pos.z + fwdZ(y) * 6, 2.3, 0.4); yield* hold(secs); a.goal = null; a.face = 'player'; if (a.armed && a.H.guns.ask(a) && a.dist < 9) { const r = yield* a.H.guns.shot(a); if (r === 'fired') yield* a.H.guns.reload(a); } }
/** You are fighting or dancing with somebody. Most of them know this is not the moment. The others get to meet your opponent. */
export function* gawk(a) { const { H } = a, G = H.G; a.face = 'player'; a.look = 'player'; a.goal = null; H.speech.line(a, P(a).locked?.type === 'fight' || G.hud.fight ? 'duel' : 'watch', 'react', { delay: G.rng.range(0.4, 2) }); a.act = G.rng.pick(['phone', 'idle', 'point']); let t = G.rng.chance(0.4) ? G.rng.range(5, 9) : 99;
  while (P(a).locked) { if ((t -= yield) < 0 && a.armed && a.sight > 0.3 && !H.guns.blocked(a)) { t = 99; a.act = 'aim'; yield* hold(1.2, () => !P(a).locked); if (P(a).locked) { H.guns.fire(a, { hit: false }); yield* H.guns.reload(a); } a.act = 'idle'; } } yield* hold(1); a.act = null; }
/** Lost sight of you: watch the spot, then go there with the gun up, then start doubting. */
export function* seek(a) {
  const { H } = a, G = H.G, R = G.rng, back = () => a.sight > 0.24; a.face = 'clue'; a.act = 'aim'; if (yield* hold(R.range(0.8, 1.5), back)) {
    if (isTree(G) && a.dist < 30 && a.blind > 1.2) { a.act = null; H.speech.line(a, 'search', 'talk'); yield* brush(a); return; }
    if (R.chance(0.5)) H.speech.line(a, 'search', 'talk'); a.face = null; const s = dist2(a.clue.x, a.clue.z, a.pos.x, a.pos.z) > 25 ? 2.7 : 1.6; a.act = s < 2 ? 'aim' : null; const p = H.nav.spot(a.clue.x + R.range(-4, 4), a.clue.z + R.range(-4, 4), 5); yield* walkTo(a, p.x, p.z, s, { near: 2, max: 7, stop: back }); if (!back()) { a.act = null; yield* scan(a, R.range(1.4, 2.4), back); }
  } a.act = null;
}
/** Threw the gun away. Go and get it, or go home. */
export function* bareHands(a) { const { H } = a, g = a.gun; if (!g || a.def.weapon === 'none') { a.go('flee'); yield; return; } yield* walkTo(a, g.body.com.x, g.body.com.z, 3, { near: 0.8, max: 9 }); yield* act(a, 'kneel', 0.9); H.gear.take(g); a.gun = null; a.arm(); }

/** A friend has left the ground. Follow the flight, then find words. */
export function* witness(a, rec) {
  const { H } = a, G = H.G, R = G.rng, b = rec.body; a.look = b.com; a.act = R.pick(a.nerve < 0.3 ? ['freeze', 'panic', 'cower'] : ['point', 'freeze', 'phone', 'wave']); const turn = () => { a.face = yawTo(a.pos.x, a.pos.z, b.com.x, b.com.z); };
  for (let t = 0; t < 2.2 && !rec.landing;) { turn(); t += yield; } if (H.watcher === a) { const n = Math.round(rec.flight || rec.dist), k = rec.landing === 'tree' ? 'treeWitness' : rec.landing === 'water' ? 'waterWitness' : 'witness'; if (k === 'witness' && n > 14 && !H.speech.own(a, 'witness') && R.chance(0.5)) H.speech.say(a, R.pick(RATINGS)(n), 'react', { delay: 0.35 }); else H.speech.line(a, k, 'react', { delay: 0.35 }); }
  yield* hold(R.range(0.3, 0.8)); a.look = null; a.act = null; if (a.unaware) { a.detect = Math.max(a.detect, 0.42); H.eyes.point(a, rec.x, rec.z); }
}

/** Enough nature. Back to the truck, where the keys are never in the first pocket. */
export function* flee(a) {
  const { H } = a, G = H.G, R = G.rng, p = P(a); E(a, 'hunter:panic'); H.speech.line(a, 'flee', 'panic'); a.gait = 'panic';
  const away = (q) => { const x = q.x - a.pos.x, z = q.z - a.pos.z, l = Math.hypot(x, z) || 1; return l + 70 * Math.max(0, (x * (p.pos.x - a.pos.x) + z * (p.pos.z - a.pos.z)) / l / (a.dist || 1)); }; const home = PULLOFFS.slice().sort((q, r) => away(q) - away(r))[0], to = H.nav.spot(home.x, home.z, 6);
  a.setGoal(to.x, to.z, 4.4, 2.5); let t = 0; while (!a.arrived && t < 90) { t += yield; if (t > 3.5 && a.dist > 22) a.gait = null; if (a.jam > 2.5) break; if (t > 6 && a.dist > 95 && !H.guns.onScreen(a)) return a.leave(); if (t > 5 && a.dist > 150) return a.leave(); }
  a.goal = null; a.gait = null; H.speech.line(a, 'keys', 'talk'); a.act = 'reload'; yield* hold(R.range(4, 6)); a.leave();
}
const E = (a, name) => a.H.G.events.emit(name, { hunter: a });

/** Took a hit and stayed up. */
export function* stagger(a) { a.open = true; a.face = 'player'; a.act = 'trip'; yield* hold(0.55); a.act = 'freeze'; yield* hold(0.9); a.act = null; a.open = false; }

/** You went down. He did not really expect that part. */
export function* triumph(a, by) { const { H } = a, G = H.G; a.look = 'player'; a.face = 'player'; yield* hold(by ? 0.7 : 1.1); if (by) H.speech.line(a, 'triumph', 'shout'); a.act = by ? G.rng.pick(['dance', 'selfie', 'call']) : G.rng.pick(['wave', 'point', 'phone']); yield* hold(30); }
