// Officer Pam, Animal Control. Polite over the megaphone, accurate with the darts, thorough with the paperwork. Three darts and you are filed.
import { yawTo, fwdX, fwdZ, smooth } from '../../../core/math.js';
import { hold } from '../moves.js';
import { stroll } from '../calm.js';
import { alarm } from '../hunt.js';

const WINDOW = 20, NAP = 3.6;                            // seconds in which three darts add up; how long you are out
export const type = {
  nerve: 1.2, wits: 1.1, range: [8, 48], react: { big: 3, dive: 2, freeze: 1, run: 1 }, snap: 1.5, menu: [['look', 3], ['map', 3], ['phone', 2], ['mutter', 2]],
  setup(a) { a.darts = []; a.off = a.H.G.events.on('player:hurt', (e) => { if (e.by === a && e.kind === 'dart') stung(a); }); },
  gone(a) { a.off?.(); },
  calm: stroll,
  /** By the book: two warnings, then the dart. */
  *alarm(a) {
    const { H } = a, P = H.G.player, R = H.G.rng; if (!a.warned) { a.warned = true; a.face = 'player'; for (let i = 0; i < 2 && a.sight > 0.2 && a.dist > 9; i++) { a.act = 'megaphone'; H.speech.line(a, 'order', 'megaphone', { prio: 78 }); a.setGoal(P.pos.x, P.pos.z, 1.5, 16); yield* hold(R.range(2.1, 2.6)); } a.goal = null; a.act = null; } yield* alarm(a);
  },
};
function stung(a) {
  const { H } = a, { G } = H, P = G.player, now = G.time; a.darts = a.darts.filter((t) => now - t < WINDOW); a.darts.push(now); const n = a.darts.length; P.effects.slow = Math.max(P.effects.slow || 0, 2 + n * 0.8); P.effects.drunk = Math.max(P.effects.drunk || 0, 3 + n * 2); if (n >= 3 && P.alive && !H.engaged()) { a.darts.length = 0; nap(a); }
}
/** Lights out for a moment. When they come back on she is standing right there with her back to you, doing your form. */
function nap(a) {
  const { H } = a, { G } = H, P = G.player, fx = G.post.fx; let t = 0; const y = P.yaw; P.vel.set(0, 0, 0); if (P.charging) P.endCharge('nap'); P.winding = false; P.windup = 0; const lock = {
    type: 'nap', input: true, look: true, move: true, immune: true,
    update(dt) { t += dt; const shut = smooth(0, 0.9, t) * (1 - smooth(NAP - 0.9, NAP, t)); lock.k = shut; fx.fade = Math.max(0, shut * 1.05 - 0.05); P.vel.set(0, 0, 0); if (t >= NAP || !P.alive) { fx.fade = 0; if (P.locked === lock) P.locked = null; P.effects.slow = 0; P.effects.drunk = 2.5; } },
    camera(cam) { const k = lock.k || 0; cam.position.y -= 1.35 * k * P.scale; cam.rotateZ(0.22 * k); cam.rotateX(-0.12 * k); cam.updateMatrixWorld(); }, bot() {},
  }; P.locked = lock; G.events.emit('player:nap', { t: NAP, by: a }); a.go('triumph', 'nap'); a.napYaw = y;
}
/** Runs while you are asleep, and for a few careless seconds afterwards. */
export function* paperwork(a) {
  const { H } = a, { G } = H, P = G.player, x = P.pos.x + fwdX(a.napYaw) * 3.1, z = P.pos.z + fwdZ(a.napYaw) * 3.1; H.speech.line(a, 'down', 'talk'); a.perched = true; const sx = a.pos.x, sz = a.pos.z; a.yaw = a.head = yawTo(sx, sz, x, z);
  try { for (let t = 0; t < 2.2;) { t += yield; const k = smooth(0, 2.2, t); a.pos.x = sx + (x - sx) * k; a.pos.z = sz + (z - sz) * k; a.pos.y = G.terrain.heightAt(a.pos.x, a.pos.z); a.speed = 2; } } finally { a.perched = false; a.speed = 0; }
  G.colliders.resolve(a.pos, a.radius); a.yaw = a.head = a.napYaw; a.face = a.napYaw; a.act = 'map'; a.unaware = true; a.detect = 0; a.focus = 0.1; H.speech.line(a, 'paperwork', 'talk', { prio: 60 }); yield* hold(4.6, () => a.detect > 0.4); a.act = null; a.face = 'player'; H.speech.line(a, 'up', 'talk', { prio: 66 }); a.look = 'player'; yield* hold(1.5); a.alarm(); a.go('alarm');
}
