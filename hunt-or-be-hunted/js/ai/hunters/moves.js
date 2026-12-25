// Building blocks for scripts. A script is a generator that runs one step at a time: `const dt = yield` hands control back until the next step.
import { wrapPi, yawTo, dist2 } from '../../core/math.js';

/** Do nothing for a while. Returns false if stop() ended it early. */
export function* hold(secs, stop) { for (let t = 0; t < secs;) { if (stop?.()) return false; t += yield; } return true; }
/** Hold a pose for a while, then let go of it. */
export function* act(a, name, secs, stop) { a.act = name; const r = yield* hold(secs, stop); if (a.act === name) a.act = null; return r; }
/** Go to a place. near = close enough. Returns true on arrival; false if stop() said so, the way is jammed, or it took too long. */
export function* walkTo(a, x, z, speed, { near = 1.2, stop, max = 70 } = {}) {
  a.setGoal(x, z, speed, near); let ok = false; for (let t = 0; t < max;) { t += yield; if (a.arrived) { ok = true; break; } if (a.jam > 2.5 || stop?.()) break; } a.goal = null; return ok;
}
/** Turn on the spot until roughly facing a point. */
export function* turnTo(a, x, z, secs = 1.4) { const y = yawTo(a.pos.x, a.pos.z, x, z); a.face = y; for (let t = 0; t < secs && Math.abs(wrapPi(a.yaw - y)) > 0.15;) t += yield; }
/** Look left, look right. The head moves, the feet do not. */
export function* scan(a, secs, stop) { const s = a.side; let t = 0; while (t < secs) { if (stop?.()) break; a.gaze = Math.sin((t / secs) * 6.283 * Math.max(1, Math.round(secs / 3))) * 1.0 * s; t += yield; } a.gaze = 0; }
/** Nearest trunk that satisfies ok(it), or null. */
export function trunk(G, x, z, r, ok = () => true) { let best = null, bd = r; for (const it of G.colliders.query(x, z, r)) { if (it.kind !== 'tree' || it.soft || !it.ref || it.r < 0.09) continue; const d = dist2(it.x, it.z, x, z); if (d < bd && ok(it)) { bd = d; best = it; } } return best; }
/** You are, for all they can tell, a tree. */
export const isTree = (G) => G.player.alive && !G.player.locked && G.player.still > 1.1 && G.player.visibility < 0.12;
