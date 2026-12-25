// Every plant in the valley, plus boulders, logs and stumps. The parts live in js/world/veg/:
//   paint, atlas, bark painted textures                      mesher, trees, undergrowth   the models
//   material, batch    one material, a few draw calls        impostor                     far trees and cheap shadows
//   planting, things   where everything stands               cover, grass                 what grows around the camera
//   forest             falling, shaking, detail levels       sunline, view                forest shade; what the camera sees
import * as THREE from 'three';
import { clamp, smooth } from '../core/math.js';
import { noiseTexture } from '../render/noisetex.js';
import { groundShade } from '../actors/shade.js';
import { buildAtlas } from './veg/atlas.js';
import { buildBark } from './veg/bark.js';
import { Mesher } from './veg/mesher.js';
import { growTrees, growNear } from './veg/trees.js';
import { growPlants } from './veg/undergrowth.js';
import { vegMaterials } from './veg/material.js';
import { Impostors } from './veg/impostor.js';
import { plantTrees, STRIDE } from './veg/planting.js';
import { Forest } from './veg/forest.js';
import { Things } from './veg/things.js';
import { Cover } from './veg/cover.js';
import { Grass } from './veg/grass.js';
import { Sunline } from './veg/sunline.js';
import { View } from './veg/view.js';

const SUN_STEP = 420; // plants whose sunlit height is refreshed per frame while the sun moves
/** How well each kind of tree hides a bull standing beside it. */
const HIDES = { spruce: 0.3, black: 0.24, pine: 0.1, birch: 0.07, aspen: 0.06, apple: 0.12, snag: 0.02, burnt: 0.02 };

export async function create(G) {
  const breathe = () => new Promise((r) => setTimeout(r, 0)), scale = () => ({ low: 0.5, medium: 0.6875 })[G.quality.tier] ?? 1;
  // ---- models ----
  let models = new Mesher();
  const lib = growTrees(models), plants = growPlants(models);
  await breathe();
  // ---- pictures ---- uniforms rather than textures, so that all materials see it when one is painted again for a better quality tier
  const tex = {
    store: { value: null },
    grain: { value: noiseTexture(G) },
    leafA: { value: null },
    leafB: { value: null },
    leafSize: { value: null },
    bark: { value: null },
    uVegCam: { value: new THREE.Vector4() },
  };
  let painted = 0, atlas = null, bark = null, mats = null, impostors = null, tier = '', recipe = '', rebuilt = true;
  /** Hand the models to the graphics card, with the arm's-length trees unless the tier has no use for them. */
  function upload() {
    if (!models) return;
    const near = G.quality.tier !== 'low';
    if (near) growNear(models, lib);
    tex.store.value?.dispose();
    tex.store.value = models.texture();
    if (near) models = null; // complete
  }
  async function paint(pause) {
    if (painted >= scale()) return;
    upload();
    const old = [atlas, bark];
    painted = scale();
    atlas = buildAtlas(G, painted);
    if (pause) await breathe();
    bark = buildBark(G, painted);
    tex.leafA.value = atlas.a;
    tex.leafB.value = atlas.b;
    tex.leafSize.value = atlas.size;
    tex.bark.value = bark.tex;
    for (const t of old) t?.dispose();
  }
  await paint(true);
  await breathe();
  // ---- places ----
  const planted = plantTrees(G, lib);
  await breathe();
  const sun = new Sunline(G), view = new View(), forest = new Forest(G, lib, plants, planted), things = new Things(G, plants, planted),
    cover = new Cover(G, plants, sun);
  await breathe();
  const grass = new Grass(G, sun, tex);
  sun.watch(forest.data, STRIDE, forest.trees.length, (a, b) => forest.touch(a, b));
  sun.watch(things.data, STRIDE, things.list.length, () => things.touch());

  function equip() {
    tier = G.quality.tier;
    const want = `${tier === 'low'} ${G.quality.msaa > 0}`, old = mats, pics = impostors, fresh = want !== recipe;
    if (fresh) {
      recipe = want;
      mats = vegMaterials(G, tex);
      impostors = new Impostors(G, lib, tex, G.env?.season === 1);
    } // otherwise the shaders would come out the same: keep the ones that are already compiled
    cover.equip();
    forest.equip(mats, impostors);
    things.equip(mats, cover);
    grass.equip();
    rebuilt = true;
    if (fresh && old) {
      old.main.dispose();
      old.depth.dispose();
      pics.dispose();
    }
  }
  await paint(false); // the tier may have changed while we were busy
  equip();
  G.events.on('quality', async () => {
    if (G.quality.tier === tier) return;
    await paint(false);
    equip();
  });
  G.events.on('context:restored', async () => {
    painted = 0;
    recipe = '';
    await paint(false);
    equip();
  });

  groundShade(G).add((ball) => {
    forest.ground(ball, view);
    things.ground(ball, view);
  });
  // Fit all draw lists to whichever camera is about to render, before anybody else asks what it sees. Mirrors (which leave layer 0 out) only show the
  // far trees, and those need no list.
  const before = G.scene.onBeforeRender;
  G.scene.onBeforeRender = (r, s, cam, rt) => {
    if (cam.layers.isEnabled(0)) fit(cam);
    before?.call(G.scene, r, s, cam, rt);
  };
  function fit(cam) {
    tex.uVegCam.value.setFromMatrixPosition(cam.matrixWorld).w = G.env?.night || 0;
    const moved = view.look(cam, rebuilt);
    forest.blend(cam !== G.camera);
    rebuilt = false;
    if (moved || forest.dirty) forest.fit(view);
    if (moved || things.dirty || cover.more) things.fit(view);
    if (moved) grass.fit(view);
    forest.shade(cam);
    things.shade(cam);
  }

  // ---- hiding ---- a 4 m grid of how much evergreen and leafy stuff is around
  const N = 260, green = new Float32Array(N * N), leafy = new Float32Array(N * N);
  const splat = (g, x, z, a, R) => {
    const u = (x + 520) / 4 - 0.5, v = (z + 520) / 4 - 0.5, n = Math.ceil(R / 4);
    for (let j = Math.floor(v) - n + 1; j <= Math.floor(v) + n; j++)
      for (let i = Math.floor(u) - n + 1; i <= Math.floor(u) + n; i++)
        if (i >= 0 && j >= 0 && i < N && j < N) g[j * N + i] += a * Math.max(0, 1 - (Math.hypot(i - u, j - v) * 4) / R);
  };
  for (const t of forest.trees) {
    const young = smooth(9, 3, t.h), a = (HIDES[t.kind] || 0.05) * (1 + 0.7 * young);
    splat(t.kind === 'birch' || t.kind === 'aspen' || t.kind === 'apple' ? leafy : green, t.x, t.z, a, 5.5);
  }
  for (const e of things.edibles) if (e.kind === 'willow' || e.kind === 'aspen') splat(leafy, e.x, e.z, e.kind === 'willow' ? 0.62 : 0.3, 5.5);
  for (const t of things.list) if (t.id === 'rootPlate' || (t.id.startsWith('rock') && t.sx > 0.9)) splat(green, t.x, t.z, 0.35, 5.5);
  const sample = (g, x, z) => {
    const u = clamp((x + 520) / 4 - 0.5, 0, N - 1.01), v = clamp((z + 520) / 4 - 0.5, 0, N - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
    return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + N] * (1 - a) + g[k + N + 1] * a) * b;
  };

  let year = 0;
  const veg = {
    trees: forest.trees,
    edibles: things.edibles,
    sightDensity: 1,
    update() {
      sun.update(sun.fresh ? SUN_STEP : 1e9);
      sun.fresh = true;
      cover.update();
      forest.update();
      grass.rise(G.dt || 0);
    },
    /** Something heavy lies here: the grass goes down and stands up again later. */
    press: (x, z, r, secs) => grass.press(x, z, r, secs),
    /** s = 0 autumn, 1 winter, 2 spring, 3 summer. Leaves, food and hiding places follow. */
    setSeason(s) {
      if (impostors.bare !== (s === 1)) impostors.bake(s === 1);
      things.regrow(s);
      veg.sightDensity = s === 1 ? 0.78 : s === 0 ? 0.92 : 1;
    },
    /** Knock a tree over toward (dx, dz). Removes its collider, leaves a stump. */
    topple: (t, dx, dz, force) => forest.topple(t, dx, dz, force),
    /** Whip the crown about and shake something loose. */
    shake: (t, amount) => forest.shake(t, amount),
    /** Nearest edible with food left. */
    nearestEdible: (x, z, max) => things.nearestEdible(x, z, max),
    /** Take a bite. Returns how much was eaten. Grows back next season. */
    bite: (e, amt) => things.bite(e, amt),
    /** 0..1 how hidden a big animal is when standing here. */
    coverAt(x, z) {
      const w = G.u.uSeason.value[1];
      return clamp((sample(green, x, z) + sample(leafy, x, z) * (1 - 0.75 * w)) * 0.8 + G.terrain.grassAt(x, z) * 0.1 * (1 - w));
    },
  };
  G.events.on('season', ({ season, year: y }) => {
    veg.setSeason(season);
    const fresh = y === undefined || (season === 0 && (y === 1 || y < year));
    year = y ?? 0;
    forest.restore(fresh ? undefined : (t) => t.r < 0.07);
  });
  veg.setSeason(G.env?.season ?? 0);
  return veg;
}
