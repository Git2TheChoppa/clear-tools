// Every person in the valley: who they are, what they wear, how they move and how they land. The parts live in humans/.
import { createMaterials } from './humans/material.js';
import { assemble, buffers, release } from './humans/mesh.js';
import { createLitter } from './humans/litter.js';
import { createPerson } from './humans/person.js';
import { groundShade } from './shade.js';

/** Metres at which people lose detail: full, simple, dot; and when they stop being drawn. */
const RANGE = { low: [9, 38, 170], medium: [13, 50, 210], high: [18, 65, 260], ultra: [26, 90, 320] };

export function create(G) {
  buffers(); const cache = new Map(), people = new Set();
  /** Shared by everybody: materials, and index lists for every combination of clothes that is being worn right now. */
  const kit = {
    ...createMaterials(G), people, shadowR: 60, lens: G.camera,
    borrow(list, lod) { const key = lod + '|' + list.join(); let e = cache.get(key); if (!e) cache.set(key, (e = { key, lod, geo: assemble(list, lod), n: 0 })); e.n++; return e; },
    giveBack(e) { if (e && --e.n <= 0) { cache.delete(e.key); release(e.geo); } },
  };
  kit.litter = createLitter(G, kit); let range = RANGE.high; const quality = () => { range = RANGE[G.quality.tier] || RANGE.high; kit.shadowR = Math.min(60, G.quality.shadowR || 60); }; quality(); G.events.on('quality', quality);
  const measure = (cam, [near, mid, far]) => { const c = cam.position; for (const p of people) { const q = p.group.position; p.detail(Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z), near, mid, far, kit.shadowR); } };
  // In the air they stare at whoever is about to draw them: you, or a trail camera, for which they put on all their detail however far away you are.
  // Mirrors leave layer 0 out, and nobody stares at a mirror.
  const before = G.scene.onBeforeRender, face = (cam) => { if (kit.lens === cam) return; kit.lens = cam; if (cam !== G.camera) measure(cam, RANGE.high); for (const p of people) p.turn(); };
  G.scene.onBeforeRender = (r, s, cam, target) => { if (cam.layers.isEnabled(0)) face(cam); before?.call(s, r, s, cam, target); }; G.scene.onAfterRender = (r, s, cam) => { if (cam.layers.isEnabled(0)) face(G.camera); };
  groundShade(G).add((ball) => { for (const p of people) p.ground(ball); kit.litter.ground(ball); });
  G.events.on('say', (e) => { for (const p of people) p.say(e); });
  return {
    /** outfit from content/hunters.js + {scale, armed, weapon, injuries, seed, female, name} -> model */
    spawn: (o) => createPerson(G, kit, o),
    update(dt) { measure(G.camera, range); kit.litter.update(dt); },
    list: people,
  };
}
