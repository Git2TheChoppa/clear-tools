// Things that would like a word with you: a pack of wolves that takes turns, and one bear with opinions. The work is in predators/*.
import { createEyes } from './predators/eyes.js';
import { createLegs } from './predators/legs.js';
import { createWolves } from './predators/wolves.js';
import { createBears } from './predators/bear.js';

export function create(G) {
  const eyes = createEyes(G), legs = createLegs(G, eyes), wolves = createWolves(G, legs), bears = createBears(G, legs);
  return {
    /** n wolves. They howl from around (x,z) first and arrive ten seconds later. target = the player or one of the family. Returns the actors. */
    spawnWolves: (n, x, z, target) => wolves.spawn(n, x, z, target),
    /** One brown bear at (x,z). Returns the actor. */
    spawnBear: (x, z, target) => bears.spawn(x, z, target),
    update(dt) { if (!G.noRender) eyes.begin(); wolves.update(dt); },
    clear() { wolves.clear(); bears.clear(); },
  };
}
