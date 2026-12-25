// A bowling league on a nature walk. The director gives everybody but the one in front a pin: {back, side} in metres from him.
// They walk like that. When a moose turns up they close ranks, turn to face it and hold very still, which is how you play the wrong end of bowling.
import { clamp, wrapPi, dist2, yawTo, fwdX, fwdZ } from '../../core/math.js';
import { SEEN } from './shooting.js';

const TURN = 0.9;                                        // radians per second for the whole triangle

/** What they share: which way it points, whether it is standing to attention, whether somebody has been knocked out of it. */
function join(a, lead) { lead.pin ??= { back: 0, side: 0 }; a.pin ??= { back: 0, side: 0 }; return (a.rack ??= lead.rack ??= { yaw: lead.yaw, at: 0, up: false, broken: false }); }
/** Everybody has a place. Stand in it, walk along in it, or shuffle back to it. to = the way the one in front points, top = the fastest they shuffle. */
export function station(a, lead, to, top) {
  const r = join(a, lead), now = a.H.G.time, k = TURN * clamp(now - r.at, 0, 0.2); r.at = now; r.yaw = wrapPi(r.yaw + clamp(wrapPi(to - r.yaw), -k, k)); if (a === lead) { a.goal = null; a.face = r.yaw; return; }
  const fx = fwdX(r.yaw), fz = fwdZ(r.yaw), b = a.pin.back - lead.pin.back, s = a.pin.side - lead.pin.side, x = lead.pos.x - fx * b - fz * s, z = lead.pos.z - fz * b + fx * s, v = lead.speed, gx = fwdX(lead.head), gz = fwdZ(lead.head);
  if (v > 0.2) { a.face = null; a.setGoal(x + gx * v * 0.7, z + gz * v * 0.7, clamp(v + ((x - a.pos.x) * gx + (z - a.pos.z) * gz) * 1.3, 0.3, top), 0.1); return; }
  const d = dist2(a.pos.x, a.pos.z, x, z); if (d > 0.25) { a.face = null; a.setGoal(x, z, clamp(0.5 + d * 1.3, 0.6, top), 0.15); } else { a.goal = null; a.face = r.yaw; }
}
/** The plan for emergencies. Returns true once it has gone wrong, false if you went away before it could. */
export function* rack(a) {
  const { H } = a, { G } = H, P = G.player, R = G.rng, r = join(a, H.leader(a) || a); r.up = true; a.look = 'player'; let t = 0, say = R.range(0.3, 12);
  while (!r.broken) {
    const lead = H.leader(a) || a; station(a, lead, yawTo(lead.pos.x, lead.pos.z, P.pos.x, P.pos.z), 2.8); a.act = a.speed < 0.2 ? 'freeze' : null; const dt = yield; t += dt;
    if ((say -= dt) < 0) { say = R.range(14, 24); H.speech.line(a, 'rack', 'talk'); } if (t > 5 && a.blind > 5) { r.up = false; a.look = a.act = null; return false; }
    if (t > 7 && a.speed < 0.2 && a.sight > SEEN && (yield* H.guns.shot(a)) === 'fired') yield* H.guns.reload(a);
  }
  a.pin = a.rack = a.look = a.act = a.face = a.goal = null; if (!a.armed) a.nerve = 0; H.speech.line(a, 'split', 'panic'); return true;
}
