// Everything underfoot, the water, and the hills beyond. The parts live in js/world/ground/.
import { buildMaps } from './ground/maps.js';
import { layerPainter, flatLayers, putToolsAway } from './ground/layers.js';
import { PatchField } from './ground/terrain.js';
import { groundMaterial, reflectedMaterial } from './ground/surface.js';
import { createHorizon } from './ground/horizon.js';
import { createSunMap } from './ground/sunmap.js';
import { createWater } from './ground/water.js';
import { createMarks } from './ground/marks.js';

/** paint: pixels per layer texture, n: cells along one terrain patch, reach: metres of the finest patches, sun: size of the light map, far: the horizon. */
const TIER = {
  low: { paint: 256, n: 8, reach: 30, sun: 256, far: { segs: 256, trees: 1800, relief: 2048 } },
  medium: { paint: 384, n: 8, reach: 38, sun: 256, far: { segs: 512, trees: 4000, relief: 4096 } },
  high: { paint: 512, n: 16, reach: 45, sun: 512, far: { segs: 512, trees: 6500, relief: 4096 } },
  ultra: { paint: 1024, n: 16, reach: 64, sun: 512, far: { segs: 512, trees: 9000, relief: 4096 } },
};

export function create(G) {
  const Q = G.quality, tier = () => TIER[Q.tier] || TIER.high, maps = buildMaps(G), horizon = createHorizon(G, maps, tier().far), sun = createSunMap(G, maps, horizon, tier().sun);
  // flat colours to start with; the real textures are painted a layer per frame once the game runs
  let paint = flatLayers(), better = null, trees = null, felled = false;
  const shared = { ...maps.uniforms, tDetail: { value: paint.detail }, tRelief: { value: paint.relief }, tSun: { value: sun.texture } };
  const land = new PatchField(G.terrain, null, { n: tier().n, fine: 0.5, reach: tier().reach }), mat = groundMaterial(G, shared, land); land.mesh.material = mat; land.mesh.receiveShadow = true; land.mesh.renderOrder = -2; land.name = 'ground'; G.scene.add(land);
  const mirrored = new PatchField(G.terrain, null, { n: 8, fine: 4, reach: 90, layer: 1 }); mirrored.mesh.material = reflectedMaterial(G, shared, mirrored); mirrored.name = 'ground in the lake'; G.scene.add(mirrored);
  const water = createWater(G, maps, shared, horizon), marks = createMarks(G, shared, water.splash);
  land.mesh.onBeforeRender = (r, s, cam) => { const p = cam.position; mat.userData.ground.value.y = p.y < G.terrain.waterHeightAt(p.x, p.z) ? 1 : 0; };

  function refine() {
    const size = tier().paint; if (better && better.size !== size) { better.dispose(); better = null; } if (!better && paint.size === size) return false;
    better ??= layerPainter(G, size); better.step(); if (!better.done) return true;
    paint.dispose(); paint = better; better = null; putToolsAway(); shared.tDetail.value = paint.detail; shared.tRelief.value = paint.relief; return false;
  }
  function applyQuality() {
    if (Q.tier === 'low') delete mat.defines.RICH; else mat.defines.RICH = 1; mat.userData.ground.value.x = Q.grassR; mat.needsUpdate = true; land.configure({ n: tier().n, fine: 0.5, reach: tier().reach }); water.quality();
  }
  applyQuality(); G.events.on('quality', applyQuality); G.events.on('tree:fall', () => { felled = true; });
  /** Colours follow the season uniforms by themselves; what changes here is the shade: bare birches, and trees that fell since. */
  function setSeason() { if (felled) { maps.setTrees(trees); water.setTrees(trees); felled = false; } sun.invalidate(true); }
  G.events.on('season', setSeason);
  G.events.on('context:restored', () => { better?.dispose(); better = null; paint.dispose(); paint = flatLayers(); shared.tDetail.value = paint.detail; shared.tRelief.value = paint.relief; });

  return {
    update(dt) {
      if (!trees && G.veg?.trees?.length) { trees = G.veg.trees; maps.setTrees(trees); water.setTrees(trees); sun.invalidate(true); }
      if (G.booted) while (refine() && G.params.has('manual'));      // stills want the finished textures at once
      sun.update(dt); water.update(dt); marks.update();
    },
    setSeason, splash: water.splash, mark: marks.mark, maps, land, water, marks,
  };
}
