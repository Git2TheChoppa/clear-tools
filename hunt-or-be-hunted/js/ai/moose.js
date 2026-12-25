// Everybody else with hooves: rival bulls, cows, calves. Spawns them and runs what they share. The brains are in ai/moose/*,
// the duel in game/fight.js (G.fight), the dance in game/court.js (G.court).
import { createKit } from './moose/kit.js';
import { createShot } from './moose/shot.js';
import { createHerd } from './moose/herd.js';
import { makeRival } from './moose/rival.js';
import { makeCow } from './moose/cow.js';
import { makeCalf } from './moose/calf.js';
import * as fight from '../game/fight.js';
import * as court from '../game/court.js';
import * as rally from '../game/rally.js';
import * as flown from '../game/flown.js';
import * as household from '../game/household.js';

export function create(G) {
  const P = G.player, K = createKit(G), shot = createShot(G), rivals = [], F = (G.fight = fight.create(G, K)), herd = createHerd(G, K, F), C = (G.court = court.create(G, K, shot)), Y = (G.rally = rally.create(G, K)), W = flown.create(G, K);
  const own = (list, a) => { const end = a.dispose; a.dispose = () => { const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); end(); }; list.push(a); return G.addActor(a); };
  const cx = { F, herd, court: C, rally: Y, flown: W };

  G.events.on('player:bellow', () => { for (const a of rivals.concat(herd.cows)) a.hear(Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z)); });
  // antlers carry a long way. Whoever was listening would like to meet the winner
  G.events.on('fight:win', () => { for (const a of herd.cows) if (!a.follow && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 220) K.later(4.5, () => a.hear(60), a); });
  // last autumn at home: the big ones say goodbye at dusk. The herd book is flow.js's business
  G.events.on('day:dusk', () => { for (const a of herd.calves) if (a.age >= 4) a.farewell(); });

  const spawnCow = (def, x, z) => own(herd.cows, makeCow(G, K, cx, def, x, z)), H = (G.family = household.create(G, K, { herd, rally: Y, spawnCow }));

  return {
    rivals, cows: herd.cows, calves: herd.calves,
    /** def from content/names.js RIVALS with this year's level, mass and size. */
    spawnRival: (def, x, z) => own(rivals, makeRival(G, K, F, def, x, z)),
    /** def from director.makeCow(). Set actor.follow and actor.family for one of your own. */
    spawnCow,
    /** def from director.makeCalf() plus scale. Always one of yours. */
    spawnCalf: (def, x, z) => own(herd.calves, makeCalf(G, K, cx, def, x, z)),
    update(dt) { if (dt <= 0) return; K.tick(dt); F.update(dt, rivals); C.update(dt); Y.update(dt); herd.update(dt); H.update(dt); for (const list of [rivals, herd.calves]) for (let i = list.length - 1; i >= 0; i--) if (list[i].gone) G.removeActor(list[i]); },
    clear() { Y.clear(); H.clear(); W.clear(); C.clear(); F.clear(); K.clear(); herd.clear(); for (const list of [rivals, herd.cows, herd.calves]) for (const a of list.slice()) G.removeActor(a); },
  };
}
