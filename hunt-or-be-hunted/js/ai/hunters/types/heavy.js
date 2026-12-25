// Big Dale. Says hello with the first barrel from a long way off. Does not run, does not dodge, does not miss with the second one at twelve metres.
// Make him waste it, then hit him like you mean it. Twice.
import { clamp, wrapPi, fwdX, fwdZ } from '../../../core/math.js';
import { hold } from '../moves.js';
import { gawk } from '../hunt.js';

const BLAST = 13, CONE = 0.2, FORCE = 0.45;              // metres, half angle, and how hard you have to hit a man like this
/** Both barrels, more or less: one honest wall of shot in front of him, wherever he happens to be pointing. */
function blast(a) {
  const { H } = a, { G } = H, P = G.player, x = P.pos.x - fwdX(P.yaw) * 0.6 - a.pos.x, z = P.pos.z - fwdZ(P.yaw) * 0.6 - a.pos.z, d = Math.hypot(x, z), off = Math.abs(wrapPi(Math.atan2(-x, -z) - a.yaw)); const hit = !H.guns.quiet && d < BLAST * 1.35 && off < CONE + 0.6 / Math.max(2, d) && G.rng.chance(d < BLAST ? 1 : 0.5) && a.sight > 0.1;
  H.guns.fire(a, { hit, dmg: a.def.dmg * clamp(1.75 - d / 16, 0.6, 1.5) * G.director.grit(), at: hit ? null : a.yaw }); for (let i = 0; i < 4; i++) H.guns.pellet(a, 0.16); P.addShake(d < 20 ? 0.5 : 0.25, 0.3); G.fx.burst({ x: a.pos.x + fwdX(a.yaw) * 1.6, y: a.pos.y + 1.4, z: a.pos.z + fwdZ(a.yaw) * 1.6, n: 7, kind: 'smoke', color: [0.6, 0.6, 0.58], size: 0.5, grow: 2.2, life: 1.3, speed: 3, spread: 0.5, vx: fwdX(a.yaw) * 4, vz: fwdZ(a.yaw) * 4 });
}
/** Shoulder it, swing after you like a barn door, fire when you are close or when he has waited long enough. slow = seconds to line up, most = patience. */
function* swing(a, slow, most) {
  const { guns, G } = a.H, P = G.player; guns.aiming.add(a); a.goal = null; a.act = 'aim'; let t = 0;
  try { while (guns.canShoot()) { const dt = yield; if (a.sight < 0.12) { if ((t -= dt) < -0.4) return; continue; } t += dt; a.aiming = Math.min(1, t / slow); G.events.emit('hunter:aim', { hunter: a, t: a.aiming }); if ((P.charging && a.dist < 7.5 && t > 0.35) || (t > slow && a.dist < BLAST + 1) || t > most) return blast(a); } } finally { guns.aiming.delete(a); a.aiming = 0; }
}
export const type = {
  nerve: 9, stoic: true, turn: 1.75, wits: 0.9, startle: 'idle', menu: [['sandwich', 2], ['beer', 1.5], ['mutter', 3], ['look', 1], ['map', 1]], react: { hold: 1 }, unshaken: () => true,
  *alarm(a) {
    const { H } = a, P = H.G.player, R = H.G.rng; a.face = 'player'; H.guns.canShoot() && H.speech.line(a, 'hold', 'shout', { delay: 1.6, still: () => a.alive && !a.unaware }); yield* hold(0.6);
    for (;;) {
      if (!P.alive) { a.goal = null; a.act = null; yield* hold(0.3); continue; } if (H.engaged()) { yield* gawk(a); continue; }
      if (!a.armed) { a.face = null; a.act = null; a.setGoal(P.pos.x, P.pos.z, 1.9, 4); if (a.dist < 14 && a.sight > 0.2) { a.goal = null; a.face = 'player'; a.act = 'shakefist'; H.speech.line(a, 'bluff', 'shout'); yield* hold(R.range(2, 3)); } yield* hold(0.6); continue; }
      if (a.sight < 0.2) { a.act = null; a.face = null; const p = a.clue; a.setGoal(p.x, p.z, 1.9, 2); const t = a.t + 2.5; while (a.t < t && a.sight < 0.24 && !a.arrived) yield; a.goal = null; if (a.sight < 0.24) { H.speech.line(a, 'search', 'talk'); yield* hold(1.4); } continue; }
      a.face = 'player'; if (H.guns.quiet && a.dist > BLAST + 3 && a.dist < 60 && H.guns.ask(a)) { yield* swing(a, 0.9, 0.9); if (H.G.time - a.shotT < 0.1) yield* H.guns.reload(a, { time: 0.9, quick: true }); continue; }
      if (a.dist > BLAST) { a.act = 'aim'; a.setGoal(P.pos.x, P.pos.z, a.dist > 40 || a.hatless ? 2.7 : 1.9, BLAST - 2); if (!(a.dist < 24 && P.charging)) { yield; continue; } } a.goal = null;
      // Shoulder it, swing after you like a barn door, fire when you are close or when he has waited long enough.
      if (!H.guns.ask(a)) { yield* hold(0.3); continue; } const slow = (a.hatless ? 1 : 1.35) * H.guns.haste(); yield* swing(a, slow, slow + 1.6);
      if (H.G.time - a.shotT < 0.1) yield* H.guns.reload(a, { time: R.range(2.2, 2.8) });
    }
  },
  hit(a, h) {
    const { H } = a, { G } = H; const need = a.open ? 0.24 : FORCE; if (h.kind !== 'tree' && h.power < need) { H.speech.line(a, 'tickle', 'talk', { prio: 75 }); if (a.unaware) a.alarm(); return { absorb: true }; }
    a.hp -= h.sneaky && h.power > 0.8 ? 2 : 1; if (a.hp <= 0) return null; H.gear.hat(a, 1.4); H.speech.line(a, 'stagger', 'alert', { delay: 0.25, prio: 90 }); if (a.unaware) a.alarm(); a.shoveX = h.dirX; a.shoveZ = h.dirZ; a.go('stagger'); G.fx.burst({ x: a.pos.x, y: a.pos.y + 1.4, z: a.pos.z, n: 10, kind: 'puff', color: [0.4, 0.34, 0.28], size: 0.35, grow: 1.4, life: 0.8, speed: 2, spread: 1 }); return { absorb: true };
  },
  /** Rocks back three steps and looks for his hat. Hit him again now. */
  *stagger(a) { a.open = true; a.act = 'trip'; for (let t = 0; t < 0.5;) { const dt = yield; t += dt; const v = 5 * (1 - t / 0.5); a.pos.x += a.shoveX * v * dt; a.pos.z += a.shoveZ * v * dt; a.H.G.colliders.resolve(a.pos, a.radius); } a.act = 'freeze'; yield* hold(1.15); a.open = false; a.act = null; },
};
