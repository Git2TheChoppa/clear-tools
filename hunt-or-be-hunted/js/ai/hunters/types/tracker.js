// Uncle Rick. Walks exactly where you walked, a little later, eyes on the ground, discussing you with himself. In a fight he likes to have something
// with teeth between him and you. Go round and come up behind him.
import { dist2, yawTo, fwdX, fwdZ } from '../../../core/math.js';
import { hold, walkTo } from '../moves.js';
import { stroll } from '../calm.js';

const LAG = 26, TRAPS = 4;                               // seconds behind you he prefers to be; how many traps he has with him
/** The best place to pick up your trail: old enough to be puzzled over, near enough to reach. */
function pickUp(a) { const { trail, G } = a.H; let best = -1, bs = 1e9; for (let i = 0; i < trail.length; i++) { const age = G.time - trail[i].t; if (age < LAG * 0.5) break; const s = dist2(trail[i].x, trail[i].z, a.pos.x, a.pos.z) + Math.abs(age - LAG) * 1.4; if (s < bs) { bs = s; best = i; } } return best < 0 ? null : trail[best]; }

/** Kneel down and leave something with a little flag on it. */
function* lay(a, secs) { const { gear, speech } = a.H; a.trapT = a.H.G.rng.range(20, 30); a.goal = null; a.act = 'kneel'; speech.line(a, 'trap', 'mutter', { delay: 0.6, prio: 34 }); yield* hold(secs); gear.trap(a.pos.x + fwdX(a.yaw) * 0.9, a.pos.z + fwdZ(a.yaw) * 0.9, a); a.act = null; }
const spare = (a) => a.trapT < 0 && a.H.gear.traps.length < TRAPS && !a.H.nav.solid(a.pos.x + fwdX(a.yaw) * 0.9, a.pos.z + fwdZ(a.yaw) * 0.9, 0.4) && a.H.G.terrain.waterDepthAt(a.pos.x, a.pos.z) < 0.02;

export const type = {
  nerve: 0.95, wits: 1.15, busy: true, range: [8, 62], react: { dive: 3.2, snap: 1, freeze: 0.8, run: 0.7 }, snap: 2.5,
  setup(a) { a.alone = true; a.trapT = 6; },
  tick(a, dt) { a.trapT -= dt; },
  /** One trap on the way that a charging moose would come, then a few steps back from it. */
  *chore(a) { const P = a.H.G.player; if (a.dist < 24 || a.dist > 75 || a.H.engaged() || !spare(a)) return; a.face = 'player'; yield* hold(0.3); yield* lay(a, 1.5); const y = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z); a.setGoal(a.pos.x + fwdX(y) * 7, a.pos.z + fwdZ(y) * 7, 2.6, 0.5); yield* hold(2, () => a.arrived); a.goal = null; },
  *calm(a) {
    const { H } = a, G = H.G, P = G.player, R = G.rng; let note = 4, warm = 0;
    for (;;) {
      let p = pickUp(a); if (!p) { const s = stroll(a); s.next(); for (let t = 0; t < 4;) { const dt = yield; t += dt; s.next(dt); } s.return(); continue; }
      a.focus = 0.42;
      while (p) {
        const age = G.time - p.t; a.look = { x: p.x, y: a.pos.y, z: p.z }; const far = dist2(p.x, p.z, a.pos.x, a.pos.z); if (!(yield* walkTo(a, p.x, p.z, far > 30 || age > 70 ? 3.1 : age > LAG ? 2.3 : 1.35, { near: 0.9, max: 25, stop: () => (note -= G.dt) < 0 && far < 20 })) && note >= 0) break;
        if (note < 0) { note = R.range(9, 15); a.goal = null; a.act = 'kneel'; H.speech.line(a, R.chance(0.6) ? 'kneel' : 'track', 'mutter', { delay: 0.7, prio: 34 }); yield* hold(R.range(2.6, 3.8)); a.act = null; }
        // The trail is getting very fresh indeed, and it comes from the wrong side.
        const close = a.dist < 8 && a.detect < 0.3; warm = close ? warm + 1 : 0; if (warm === 2) { a.act = 'kneel'; H.speech.line(a, 'behind', 'talk', { prio: 60 }); yield* hold(2.4); a.act = null; }
        if (a.dist > 14 && a.dist < 120 && spare(a)) yield* lay(a, 2.2);
        const i = H.trail.indexOf(p), q = i < 0 ? null : H.trail[i + 1];
        // The prints stop at the lake and go on somewhere else.
        if (q && dist2(q.x, q.z, p.x, p.z) > 7 && G.terrain.waterDepthAt((p.x + q.x) / 2, (p.z + q.z) / 2) > 0.3) { a.act = 'binoculars'; H.speech.line(a, 'water', 'talk', { delay: 0.8 }); yield* hold(3.2); a.act = null; }
        p = q; if (p && G.time - p.t < 3) { a.look = null; a.act = 'kneel'; yield* hold(2); a.act = null; p = null; }
      } a.look = null; yield* hold(0.3);
    }
  },
};
