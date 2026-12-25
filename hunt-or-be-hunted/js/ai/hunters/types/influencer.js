// Chad Buckmaster. Walks backwards, films himself, reads the chat aloud, and turns his back on a charging moose if the light is good.
import { clamp, dist2, yawTo, wrapPi, fwdX, fwdZ } from '../../../core/math.js';
import { hold, act, walkTo } from '../moves.js';
import { alarm } from '../hunt.js';

/** Say cheese. Only works on people looking at it. */
function flash(a) {
  const { G } = a.H, P = G.player, off = Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) - P.yaw)), k = clamp(1.25 - off / 0.8) * clamp(1.3 - a.dist / 20); const x = a.pos.x + fwdX(a.yaw) * 0.6, z = a.pos.z + fwdZ(a.yaw) * 0.6; G.fx.burst({ x, y: a.pos.y + 1.75, z, n: 1, kind: 'spark', color: [6, 6, 6.5], size: 1.6, life: 0.12, speed: 0, lit: 0 });
  G.events.emit('flash', { x, y: a.pos.y + 1.75, z, k, hunter: a }); if (k > 0 && G.sight({ x: a.pos.x, y: a.pos.y + 1.7, z: a.pos.z }, P.eye) > 0.3) G.post.fx.flash = Math.max(G.post.fx.flash, 0.95 * k);
}
function* selfie(a, manner) { a.act = 'selfie'; a.focus = 0.3; a.H.speech.line(a, 'pose', manner); yield* hold(0.9); flash(a); yield* hold(0.7); a.act = null; a.focus = 1; }

export const type = {
  nerve: 0.7, aim: 0.65, bite: 1.3, startle: 'freeze', busy: true, range: [7, 58], react: { selfie: 4, freeze: 2, run: 2, snap: 0 }, snap: 1.5,
  setup(a) { a.drone = a.H.gear.drone(a); },
  /** The drone keeps an eye on you, and everybody else keeps an eye on the drone. */
  tick(a, dt) { const { H } = a, P = H.G.player; a.drone.at = !a.unaware && a.alive && !a.retired && a.dist < 70 ? P : null; if (a.drone.at && (a.pingT = (a.pingT || 6) - dt) < 0) { a.pingT = 7; for (const q of H.list) if (q !== a && q.dist < 160) { q.hunch ??= { x: 0, z: 0 }; q.hunch.x = P.pos.x; q.hunch.z = P.pos.z; } } },
  *calm(a) {
    const { H } = a, G = H.G, R = G.rng; let say = 2; for (;;) {
      const g = a.hunch || a.pos, off = dist2(g.x, g.z, a.pos.x, a.pos.z);
      // A long way from the talent: jog there, forwards for once.
      if (off > 75 && a.dist > 70) { const y = yawTo(a.pos.x, a.pos.z, g.x, g.z) + R.range(-0.3, 0.3), p = H.nav.spot(a.pos.x + fwdX(y) * 40, a.pos.z + fwdZ(y) * 40, 6); a.act = null; yield* walkTo(a, p.x, p.z, a.dist > 150 ? 3.5 : 2.6, { near: 4, max: 20 }); if (a.dist < 150) yield* selfie(a, 'talk'); continue; }
      const y = yawTo(a.pos.x, a.pos.z, g.x, g.z) + R.range(-0.9, 0.9), p = H.nav.spot(a.pos.x + fwdX(y) * 16, a.pos.z + fwdZ(y) * 16, 6);
      // Backwards, at arm's length from his own face.
      a.back = true; a.act = 'selfie'; a.focus = 0.45; a.setGoal(p.x, p.z, 1.15, 1.5); for (let t = 0; t < 15 && !a.arrived && a.jam < 1;) { const dt = yield; t += dt; if ((say -= dt) < 0) { say = R.range(5, 8); H.speech.line(a, R.chance(0.65) ? 'vlog' : 'idle', 'talk'); } if (t > 4 && R.chance(dt * 0.035)) { a.goal = null; a.back = false; a.act = 'trip'; yield* hold(0.7); a.act = 'dive'; yield* hold(1); H.speech.line(a, 'tripped', 'talk'); a.act = 'getup'; yield* hold(1.2); break; } }
      a.goal = null; a.back = false; a.act = null; yield* hold(0.5); if (R.chance(0.6)) yield* selfie(a, 'talk'); else yield* act(a, 'phone', R.range(3, 5)); yield* hold(R.range(0.5, 1.5));
    }
  },
  alarm,
  fired(a) { if (a.H.G.rng.chance(0.5)) a.H.speech.line(a, 'pose', 'talk', { delay: 0.8, still: () => a.alive }); },
  reacts: {
    /** You, charging, over his shoulder. Best thumbnail of his career. */
    *selfie(a) { const P = a.H.G.player; a.face = P.yaw; a.act = 'selfie'; a.H.speech.line(a, 'pose', 'panic'); for (let t = 0; t < 2.6 && P.charging;) { a.face = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z); t += yield; } flash(a); yield* hold(0.8); a.act = null; },
  },
};
