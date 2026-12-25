// Slippery Pete. Never in the open, never in the same place twice. Follow the cigarette smoke.
import { dist2, yawTo, fwdX, fwdZ } from '../../../core/math.js';
import { hold, scan, walkTo, trunk } from '../moves.js';
import { bareHands, seek, gawk } from '../hunt.js';

/** A trunk to stand behind, as seen from you: {x, z, t}. */
function cover(a, x, z, r) { const { H } = a, G = H.G, P = G.player, t = trunk(G, x, z, r, (it) => it !== a.tree && it.r > 0.12); if (!t) return null; const y = yawTo(P.pos.x, P.pos.z, t.x, t.z), side = a.side * 0.34; return { t, x: t.x + fwdX(y) * (t.r + 0.5) - fwdZ(y) * side, z: t.z + fwdZ(y) * (t.r + 0.5) + fwdX(y) * side }; }
function* smoke(a, secs) { const { G } = a.H; a.act = 'drink'; for (let t = 0, puff = 0.8; t < secs && a.detect < 0.15;) { const dt = yield; t += dt; if ((puff -= dt) < 0 && a.dist < 110) { puff = 1.5; G.fx.burst({ x: a.pos.x + fwdX(a.yaw) * 0.25, y: a.pos.y + 1.62, z: a.pos.z + fwdZ(a.yaw) * 0.25, n: 4, kind: 'smoke', color: [0.62, 0.62, 0.64], alpha: 0.5, size: 0.16, grow: 2.6, life: 3.2, speed: 0.25, up: 0.5, spread: 0.3, lit: 1 }); } } a.act = null; }

export const type = {
  nerve: 0.6, hidden: true, wits: 1.1, busy: true, range: [8, 66], react: { run: 4, dive: 1.6, throw: 0.8 }, snap: 2,
  /** Tree to tree, with a break for his nerves behind each one. */
  *calm(a) {
    const { H } = a, R = H.G.rng; for (;;) {
      const g = a.hunch || a.pos, d = dist2(g.x, g.z, a.pos.x, a.pos.z), y = yawTo(a.pos.x, a.pos.z, g.x, g.z) + R.range(-0.7, 0.7), n = Math.min(Math.max(d, 8), a.dist > 80 ? 34 : 15), c = cover(a, a.pos.x + fwdX(y) * n, a.pos.z + fwdZ(y) * n, 9) || H.nav.spot(a.pos.x + fwdX(y) * n, a.pos.z + fwdZ(y) * n, 5);
      a.gait = a.dist < 90 ? 'sneak' : null; yield* walkTo(a, c.x, c.z, a.dist < 90 ? 1.7 : 2.7, { near: 0.6, max: 24 }); a.gait = null; a.tree = c.t || null; if (a.dist < 60) H.speech.line(a, 'idle', 'whisper'); if (R.chance(0.6)) yield* smoke(a, R.range(4, 8)); else yield* scan(a, R.range(2, 4));
    }
  },
  /** Lean out, shoot, be somewhere else before the echo. */
  *alarm(a) {
    const { H } = a, P = H.G.player, R = H.G.rng; a.startled = true; yield* hold(0.3); for (;;) {
      if (a.nerve <= 0) return void a.go('flee'); if (!a.armed) { yield* bareHands(a); continue; } if (H.engaged()) { yield* gawk(a); continue; } if (a.sight < 0.22) { yield* seek(a); continue; }
      const r = yield* H.guns.shot(a); if (r === 'busy') { yield* hold(0.4); continue; } a.hidden = true; const y = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + a.side * R.range(0.9, 1.7), c = cover(a, a.pos.x + fwdX(y) * 11, a.pos.z + fwdZ(y) * 11, 9); a.side *= -1;
      if (c) { a.gait = 'sneak'; yield* walkTo(a, c.x, c.z, 3.4, { near: 0.6, max: 5 }); a.gait = null; a.tree = c.t; } yield* H.guns.reload(a, { time: R.range(0.9, 1.5) });
    }
  },
};
