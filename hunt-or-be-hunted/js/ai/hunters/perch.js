// People in trees who meant to be there, or at least meant to be somewhere you are not.
import { clamp, yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';
import { hold } from './moves.js';

const UP = 3.1;                                          // metres: just out of antler range
export function createPerch(H) {
  const { G } = H, P = G.player, E = G.events;
  /** Somebody rams a trunk: whoever is attached to it comes along. */
  const ram = ({ tree, x, z, force = 9 }) => {
    const X = x ?? tree?.x, Z = z ?? tree?.z; for (const a of H.people.slice()) {
      if (a.snagged && a.snagged === tree) a.snagged = null;
      const at = a.trunk; if (!at || !a.alive || dist2(at.x, at.z, X, Z) > 1.5) continue; if (a.type.rammed) { a.type.rammed(a, force); continue; } knock(a, clamp(force / 20, 0.2, 0.6));
    }
  };
  E.on('tree:ram', ram); E.on('tree:smash', ({ tree }) => ram({ tree, force: 12 })); E.on('prop:ram', ({ it, force }) => { if (it.kind === 'stand') ram({ x: it.x, z: it.z, force }); });
  /** Shaken loose, in the direction the moose was going. */
  function knock(a, power) { const d = a.dist || 1, dx = (a.pos.x - P.pos.x) / d, dz = (a.pos.z - P.pos.z) / d, l = Math.hypot(dx, dz) || 1; G.combat.hit(a, { kind: 'tree', power, dirX: dx / l, dirZ: dz / l, up: 0.75 }); }

  /** Climb the trunk `t`, hug it, reconsider everything, come down when it has been quiet for a while. */
  function* hangOn(a, t) {
    const y0 = G.terrain.heightAt(t.x, t.z), y = yawTo(a.pos.x, a.pos.z, t.x, t.z), d = t.r + 0.24; a.perched = true; a.trunk = t; a.goal = null; a.act = 'climb'; a.yaw = a.head = y; a.pos.x = t.x - fwdX(y) * d; a.pos.z = t.z - fwdZ(y) * d;
    const ride = function* (from, to, secs) { for (let p = 0; p < 1;) { p = Math.min(1, p + (yield) / secs); a.pos.y = y0 + from + (to - from) * clamp(p - Math.sin(p * 22) * 0.035 * (1 - p)); } };
    try {
      yield* ride(0, UP, 1.5); H.speech.line(a, 'treed', 'shout'); let calm = 0, say = 7; for (let t0 = 0; t0 < 45 && calm < 5;) { const dt = yield; t0 += dt; calm = a.dist > 20 || !P.alive ? calm + dt : 0; if ((say -= dt) < 0) { say = G.rng.range(6, 11); H.speech.line(a, 'treed', 'shout'); } }
      yield* ride(UP, 0, 1.8); yield* hold(0.4);
    } finally { a.perched = false; a.trunk = null; a.act = null; }
  }
  return { hangOn, knock };
}
