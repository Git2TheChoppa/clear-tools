// Animal models: bull, cow, calf, wolf, bear, and costume (two men in a rented moose suit).
// Meshes are sculpted and baked offline (tools/bake-creatures.mjs); everything that moves is computed here, see creatures/rig.js and creatures/acts.js.
import * as THREE from 'three';
import { unpack } from './creatures/pack.js';
import { coatMaterials } from './creatures/coat.js';
import { makeLayout } from './creatures/rig.js';
import { Animal } from './creatures/animal.js';
import { KINDS } from './creatures/kinds.js';
import { groundShade } from './shade.js';
import bull from './creatures/data/bull.js';
import cow from './creatures/data/cow.js';
import calf from './creatures/data/calf.js';
import wolf from './creatures/data/wolf.js';
import bear from './creatures/data/bear.js';
import costume from './creatures/data/costume.js';

const DATA = { bull, cow, calf, wolf, bear, costume };

export function create(G) {
  const species = {}, live = new Set(), water = new Map();
  function load(kind) {
    const K = KINDS[kind], p = unpack(DATA[kind]), mats = coatMaterials(G, K.coat, p.meta); const S = { K, meta: p.meta, lods: p.lods, hairy: p.hairy, mats, layout: makeLayout(p, K), sphere: new THREE.Sphere(new THREE.Vector3(0, p.meta.top * 0.55, 0), p.meta.length * 0.95) };
    for (const g of p.lods) g.boundingSphere = S.sphere; return S;
  }
  for (const k in DATA) species[k] = load(k);
  const smooth = () => { for (const k in species) { const f = species[k].mats.fur, on = G.quality.msaa > 0; if (f.alphaToCoverage !== on) { f.alphaToCoverage = on; f.needsUpdate = true; } } }; smooth(); G.events.on('quality', smooth);

  /** Is there water within reach, so that this animal can be seen reflected in it? Looked up now and then. */
  function wet(m) { const t = water.get(m); if (t && G.frame - t.at < 40) return t.on; const e = m.group.matrixWorld.elements, T = G.terrain; let on = false; for (let i = 0; i < 5 && !on; i++) on = T.waterDepthAt(e[12] + (i === 1 ? 7 : i === 2 ? -7 : 0), e[14] + (i === 3 ? 7 : i === 4 ? -7 : 0)) > 0; if (t) { t.at = G.frame; t.on = on; } else water.set(m, { at: G.frame, on }); return on; }
  groundShade(G).add((ball) => { for (const m of live) m.ground(ball); });
  const home = { delete(m) { live.delete(m); water.delete(m); } };
  return {
    update() { const c = G.camera.position, q = G.quality; for (const m of live) if (m.group.visible) m.stage(c, q, q.reflect > 0 && wet(m)); },
    /** o: {scale, antlers: {size, points, seed, velvet, left, right}, coat: null | white | black | pale | singed | muddy, seed} */
    spawn(kind, o = {}) { const m = new Animal(G, species[kind] || species.bull, kind, o, home); live.add(m); return m; },
  };
}
