// Half a tonne of moose is coming. What each of them does about it, in the second or so they have.
// Two promises to the player: a well-timed charge cannot be dodged, and nobody dodges twice in a row.
import { lerp, yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';
import { hold, walkTo, trunk } from './moves.js';

const NOTICE = 17, BUSY = new Set(['down', 'after', 'react', 'stagger', 'triumph']);
const DODGE = new Set(['dive', 'climb']);

export function createPanic(H) {
  const { G } = H, P = G.player, E = G.events; let dodged = false;                  // did the last charge at somebody end in a dodge?
  E.on('player:hit', ({ target, kind }) => { if (kind === 'charge' && target.kind === 'hunter' && H.charge) H.charge.landed = true; });
  E.on('player:charge:end', () => { const c = H.charge; if (c?.landed) dodged = false; else if (c?.met) dodged = !!c.dodged; });

  const passed = (a) => !P.charging || (P.pos.x - a.pos.x) * fwdX(P.chargeYaw) + (P.pos.z - a.pos.z) * fwdZ(P.chargeYaw) > 1.2;
  /** Seconds until you arrive. */
  const eta = (a) => Math.max(0, a.dist - 1.6) / Math.max(4, P.speed);
  /** Lying on the ground after a dive or a fall. A gift. */
  function* flat(a, secs) { a.open = true; a.goal = null; a.act = 'dive'; yield* hold(secs); a.act = 'getup'; yield* hold(0.8); a.act = null; a.open = false; }

  const REACT = {
    /** Sandwich halfway to mouth. */
    *freeze(a) { a.face = 'player'; a.act = 'freeze'; H.speech.line(a, 'freeze', 'panic'); yield* hold(3, () => passed(a)); yield* hold(0.6); },
    *cower(a) { a.act = 'cower'; H.speech.line(a, 'cower', 'panic'); yield* hold(3, () => passed(a)); yield* hold(1.2); },
    *big(a) { a.face = 'player'; a.act = 'shakefist'; H.speech.line(a, 'big', 'alert'); yield* hold(3, () => passed(a)); yield* hold(0.6); },
    /** The fastest human alive loses to a moose by a lot. */
    *run(a) {
      a.gait = 'panic'; H.speech.line(a, 'run', 'panic'); E.emit('hunter:panic', { hunter: a }); const swerve = a.side * G.rng.range(0.15, 0.55), v = lerp(4.5, 5.6, G.rng.next()); let t = 0, turn = 0;
      while (t < 5.5) {
        const dt = yield; t += dt; if ((turn -= dt) <= 0) { turn = 0.35; const y = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + swerve; a.setGoal(a.pos.x + fwdX(y) * 9, a.pos.z + fwdZ(y) * 9, v, 0.5); }
        const left = P.charging ? (P.chargeDur - P.chargeT) * P.speed : 0; if (P.charging && a.dist < 9 && left < a.dist + 1.5 && t > 0.4) { a.act = 'trip'; a.goal = null; yield* hold(0.5); yield* flat(a, 1.5); break; }
        if (!P.charging && t > 1.8 && a.dist > 16) break; if (!P.charging && t > 3.4) break;
      } a.gait = null; a.goal = null;
    },
    /** Out of the way at the last moment, into the mud. */
    *dive(a) {
      a.face = 'player'; a.act = 'sneak'; while (P.charging && eta(a) > 0.46 && !passed(a)) yield; if (passed(a)) { a.act = null; return; }
      const fx = fwdX(P.chargeYaw), fz = fwdZ(P.chargeYaw), off = (a.pos.x - P.pos.x) * -fz + (a.pos.z - P.pos.z) * fx, s = Math.abs(off) > 0.25 ? Math.sign(off) : a.side; H.charge.dodged = true; a.face = Math.atan2(fz * s, -fx * s); a.act = 'dive'; a.perched = true;
      try { for (let t = 0; t < 0.44;) { const dt = yield, v = 8.2 * (1 - t * 0.9); t += dt; a.pos.x += -fz * s * v * dt; a.pos.z += fx * s * v * dt; G.colliders.resolve(a.pos, a.radius); a.pos.y = G.terrain.heightAt(a.pos.x, a.pos.z); } } finally { a.perched = false; }
      H.speech.line(a, 'dive', 'react', { delay: 0.5, still: () => a.alive }); yield* flat(a, 1.7);
    },
    /** Up the nearest tree, badly. Ram it and he comes down again. */
    *climb(a) {
      const t = refuge(a); if (!t) return void (yield* REACT.run(a)); H.speech.line(a, 'climb', 'panic'); const y = yawTo(t.x, t.z, a.pos.x, a.pos.z), d = t.r + 0.3; if (!(yield* walkTo(a, t.x + fwdX(y) * d, t.z + fwdZ(y) * d, 4.8, { near: 0.5, max: 2 }))) return; yield* H.hangOn(a, t);
    },
    *throw(a) { a.face = 'player'; a.act = 'aim'; yield* hold(0.18); H.speech.line(a, 'throw', 'panic'); a.act = 'wave'; a.gun = H.gear.hurl(a); yield* hold(0.35); a.act = null; yield* G.rng.chance(0.6) ? REACT.run(a) : REACT.freeze(a); },
    /** Behind somebody slower. */
    *hide(a) {
      const f = H.friendOf(a, 8); if (!f) return void (yield* REACT.cower(a)); H.speech.line(a, 'hide', 'panic'); f.turnTo = a; for (let t = 0; t < 2.6 && !passed(a);) { const y = yawTo(P.pos.x, P.pos.z, f.pos.x, f.pos.z); a.setGoal(f.pos.x + fwdX(y) * 1, f.pos.z + fwdZ(y) * 1, 5, 0.35); if (a.arrived) { a.act = 'cower'; a.face = 'player'; } t += yield; if (!f.alive) break; } a.act = null; a.goal = null; yield* hold(0.5);
    },
    /** Already lined up: one from the hip before the antlers arrive. */
    *snap(a) { a.face = 'player'; a.act = 'aim'; yield* hold(0.12); if (a.armed && !a.empty && P.alive && a.sight > 0.1) H.guns.fire(a, { hit: H.guns.quiet ? false : G.rng.chance(H.guns.chance(a) * 0.75) }); a.act = 'shoot'; yield* hold(0.3); a.act = 'freeze'; yield* hold(2, () => passed(a)); },
    /** Stands his ground and keeps doing what he was doing. */
    *hold(a) { a.go('alarm'); yield; },
    /** End of the dock. Water, water, moose. */
    *corner(a) { a.face = 'player'; a.act = 'freeze'; H.speech.line(a, 'cornered', 'panic'); yield* hold(3, () => passed(a)); yield* hold(0.6); },
    /** Heard it, turned round, wishes he had not. */
    *gasp(a) { a.face = 'player'; a.act = 'freeze'; H.speech.line(a, 'freeze', 'panic'); yield* hold(2.5, () => passed(a)); yield* hold(0.5); },
    /** Stepped in somebody's bear trap. */
    *trap(a) { a.act = 'panic'; a.goal = null; H.speech.line(a, 'trapped', 'shout'); yield* hold(1.4); a.act = 'kneel'; yield* hold(1.8); },
  };
  /** A trunk worth climbing that is not on your side of him. */
  const refuge = (a) => trunk(G, a.pos.x, a.pos.z, 6.5, (t) => t.r < 0.45 && t.h > 5 && dist2(t.x, t.z, P.pos.x, P.pos.z) > a.dist - 1);

  function choose(a) {
    if (H.nav.cornered(a.pos.x, a.pos.z)) return 'corner'; if (a.pin && !a.rack?.broken) return 'freeze';
    const T = a.type, c = H.charge, w = { ...(T.react || { freeze: 3, run: 3, climb: 1.4, throw: 1.2, big: 1.2, hide: 2, cower: 1, dive: 0.6 }) }; const shot = a.lastAim > 0.45 && a.armed && !a.empty && G.time - a.aimedT < 0.6;
    if (shot) w.snap = (T.snap ?? 3) * (a.nerve > 0.4 ? 2 : 1); if (!a.armed) w.throw = 0; if (!H.friendOf(a, 8)) w.hide = 0; if (a.dist < 11 || !refuge(a)) w.climb = 0; if (dodged || (c.power > 0.9 && a.dist < 13) || H.list.some((q) => q !== a && q.dodging === c.id)) w.dive = w.climb = 0; if (a.lastReact) w[a.lastReact] *= 0.3;
    const pick = G.rng.weighted(Object.entries(w).filter((e) => e[1] > 0), (e) => e[1]); return pick ? pick[0] : 'freeze';
  }

  return {
    /** Watch the charge and hand out reactions, once per person per charge. */
    update() {
      const c = H.charge; for (const a of H.list) if (a.aiming > 0) { a.lastAim = a.aiming; a.aimedT = G.time; } if (!c?.live || !P.charging) return; const fx = fwdX(P.chargeYaw), fz = fwdZ(P.chargeYaw);
      for (const a of H.list) {
        if (a.minded === c.id || !a.alive || a.dist > NOTICE || a.perched || BUSY.has(a.stage)) continue; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, on = dx * fx + dz * fz, off = Math.abs(dx * -fz + dz * fx); if (on < -0.5 || off > 1.8 + on * 0.3) continue;
        if (a.oblivious) { if (a.dist < 8.5) { a.minded = c.id; a.go('react', 'gasp'); } continue; } a.minded = c.id; if (a.asleep) continue; if (c.ambush.has(a)) { if (a.detect > 0.2 && G.rng.chance(0.6)) a.go('react', 'gasp'); continue; }
        if (a.unaware) a.alarm(!a.type.unshaken?.(a)); if (a.type.unshaken?.(a)) continue; const what = a.type.choose?.(a, c) || choose(a); if (DODGE.has(what)) a.dodging = c.id; a.lastReact = what; a.go('react', what); c.met = true;
      }
    },
    *react(a, what) { if (what !== 'gasp' && what !== 'trap') yield* hold(lerp(0.3, 0.1, a.skill)); yield* (a.type.reacts?.[what] || REACT[what] || REACT.freeze)(a); a.nerve -= 0.05; if (a.unaware && what !== 'trap') a.alarm(); },
    REACT, passed, flat,
    clear() { dodged = false; },
  };
}
