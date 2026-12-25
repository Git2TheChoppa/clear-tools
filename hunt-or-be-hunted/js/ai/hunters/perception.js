// What a person notices. Looking is sampled a few times a second per person, listening is cheap and runs every step. Results:
//   a.sight  0..1  how clearly they can pick you out right now (also what a bullet would have to get through)
//   a.detect 0..1  how sure they are that there is a moose. HUH = curious, SURE = alarmed
//   a.clue   {x,z} where they think you are
import { clamp, lerp, smooth, wrapPi, dist2, yawTo } from '../../core/math.js';
import { sightLine } from '../../core/colliders.js';

export const HUH = 0.18, SURE = 0.5;
const AMBUSH = 16;                                       // a charge that starts this close to somebody unaware stays an ambush

export function createPerception(H) {
  const { G } = H, P = G.player, E = G.events;

  /** Sharp in front, vague at the sides, nothing behind. `off` = angle from the nose in radians. */
  const cone = (off, focus) => (off < 0.55 ? 1 : off < 1.15 ? lerp(1, 0.4, (off - 0.55) / 0.6) * lerp(0.5, 1, focus) : off < 1.85 ? lerp(0.4, 0.06, (off - 1.15) / 0.7) * focus : 0);
  const byDistance = (d) => (d < 8 ? 2.6 : d < 30 ? lerp(2.6, 1.3, (d - 8) / 22) : lerp(1.3, 0.3, clamp((d - 30) / 70)));

  function glance(a) {
    a.sight = a.notice = 0; const d = a.dist, eyes = a.eyes * (a.act === 'binoculars' ? 1.6 : 1); if (!P.alive || a.asleep || d > eyes) return;
    const off = Math.abs(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw - a.gaze)), k = a.unaware ? cone(off, a.focus) : off < 1.9 ? 1 : 0; if (k <= 0) return;
    const y = a.pos.y + a.eyeH, haze = Math.exp(-((d * G.u.uFogCol.value[3]) ** 2)); let line = sightLine(G, a.pos.x, y, a.pos.z, P.eye.x, P.eye.y - 0.35, P.eye.z) * haze;
    // Half behind a trunk: the rest of a moose is 2 m further back and may still stick out.
    if (line < 0.3 && d < 60) line = Math.max(line, 0.8 * haze * sightLine(G, a.pos.x, y, a.pos.z, P.pos.x + Math.sin(P.yaw) * 1.6, P.pos.y + 1.4, P.pos.z + Math.cos(P.yaw) * 1.6));
    const lamp = G.env.night > 0.5 && off < 0.5 && d < 36 ? 2.3 : 1;
    // Standing still in cover makes you a tree, even for somebody who was just aiming at you.
    const blend = smooth(0.5, 1.5, P.still) * (P.mods.treeform ? 1 : smooth(0.22, 0.5, P.cover)) * smooth(7, 15, d); const gloom = 1 - 0.8 * G.env.night * smooth(24, 50, d);     // after dark they see what a headlamp reaches, and shapes beyond that
    a.sight = line * (1 - blend) * gloom * (P.underwater ? 0 : 1);
    const v = P.visibility * lamp; if (P.still > 1 && v < 0.1 && d > 1.9) return; a.notice = 0.62 * v * k * line * byDistance(d) * a.wits * (a.rushT > G.time ? 1.6 : 1);
  }
  /** Hooves, by loudness. Nobody hears much while chewing. */
  function hear(a) { if (P.noise < 0.05 || !P.alive) return 0; const r = 40 * P.noise * a.ears * lerp(0.45, 1, a.focus) * (1 - 0.35 * G.env.rain) * (a.asleep ? 0.4 : 1); return a.dist < r ? 0.3 + 0.34 * (1 - a.dist / r) : 0; }

  const S = {
    update(a, dt) {
      if (a.oblivious) { a.detect = 0; a.unaware = true; if (P.charging && a.dist < 9) a.sight = 1; return; }
      if ((a.glanceT -= dt) <= 0) { a.glanceT = 0.13 + G.rng.next() * 0.05; glance(a); }
      const sound = hear(a), rate = a.notice + sound; a.blind = rate > 0.02 || a.sight > 0.08 ? 0 : a.blind + dt;
      if (rate > 0.02) { const j = a.notice > sound ? 0 : a.dist * 0.12; if (a.unaware || a.notice > 0) S.point(a, P.pos.x + (j ? G.rng.range(-j, j) : 0), P.pos.z + (j ? G.rng.range(-j, j) : 0)); }
      if (a.unaware) {
        // Somebody caught from behind may turn round in time to see it, but not in time to do anything about it.
        const cap = H.charge && H.charge.ambush.has(a) ? SURE - 0.01 : 1; a.detect = rate > 0.02 ? Math.min(cap, a.detect + rate * dt) : a.blind > 0.8 ? Math.max(0, a.detect - 0.06 * dt) : a.detect;
      } else if (a.sight > 0.08) a.detect = Math.min(1, a.detect + 1.5 * dt); else if (a.blind > 0.8) a.detect = Math.max(0, a.detect - a.forget * dt);
    },
    /** Where they think you are. */
    point(a, x, z) { a.clue.x = x; a.clue.z = z; a.clue.t = G.time; },
    /** Something loud happened at x,z. Everybody within r turns round. level = how alarming. */
    noise(x, z, r, level = 0.3, except) {
      for (const a of H.people) { if (a === except || !a.alive || a.stage === 'down' || a.oblivious) continue; const d = dist2(a.pos.x, a.pos.z, x, z); if (d > r) continue; if (a.asleep && level < 0.25) continue; if (a.unaware) { S.point(a, x, z); a.detect = Math.max(a.detect, Math.min(SURE - 0.02, level * lerp(1.2, 0.6, d / r))); } }
    },
  };
  E.on('player:charge:start', ({ power }) => { H.charge = { id: (H.charge?.id || 0) + 1, power, t: G.time, live: true, ambush: new Set() }; for (const a of H.people) if (a.alive && a.unaware && a.detect < 0.35 && a.dist < AMBUSH) H.charge.ambush.add(a); });
  E.on('player:charge:end', () => { if (H.charge) { H.charge.live = false; H.charge.ambush.clear(); } });
  E.on('tree:fall', ({ tree }) => S.noise(tree.x, tree.z, 65, 0.4)); E.on('tree:ram', ({ x, z, tree }) => S.noise(x ?? tree.x, z ?? tree.z, 40, 0.3)); E.on('prop:smash', ({ x, z }) => S.noise(x, z, 50, 0.4)); E.on('prop:ram', ({ it }) => S.noise(it.x, it.z, 38, 0.3));
  E.on('player:bellow', () => S.noise(P.pos.x, P.pos.z, 95, 0.42)); E.on('fight:clash', () => S.noise(P.pos.x, P.pos.z, 60, 0.34));
  E.on('hunter:shoot', ({ hunter }) => { for (const a of H.people) {
      if (a === hunter || !a.alive || !a.unaware || a.oblivious || a.retired) continue; const d = dist2(a.pos.x, a.pos.z, hunter.pos.x, hunter.pos.z), x = P.pos.x + G.rng.range(-14, 14), z = P.pos.z + G.rng.range(-14, 14); if (d > 220) continue;
      a.hunch ??= { x, z }; a.hunch.x = x; a.hunch.z = z; if (d < 110) { S.point(a, x, z); a.detect = Math.max(a.detect, 0.3); }
    }
  });
  return S;
}
