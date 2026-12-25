// Shaders and buffers, made ready before anybody needs them. While the modules load, each one that is finished hands its shaders to the
// graphics driver, which compiles them side by side with us. Behind the loading page, everything the title shows is then drawn piece by piece.
// The rest of the cast follows behind the title: that wait happens while the player picks a name, and nothing has to compile in the first charge.
import * as THREE from 'three';
import { PLACES } from '../world/layout.js';
import { HUNTERS } from '../content/hunters.js';

const nap = (ms) => new Promise((r) => setTimeout(r, ms)), CELLAR = -700, ONLY = 31; // metres: deep under the valley, in the scene but in nobody's picture | a layer for drawing one thing at a time

export function createWarmup(G) {
  const R = G.renderer, gl = R.getContext(), px = new Uint8Array(4), log = (G.compiled = { first: 0, rest: 0, wait: 0, programs: 0 }), cast = [], met = new WeakSet(), drawn = new WeakSet();
  let small = null, hurry = 0, end = null, tell = null, begun, t0 = 0; const whole = new Promise((r) => { begun = r; });
  const sync = () => { R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; // returns when the card has done everything it was asked to

  /** Hand every shader of a thing to the graphics driver without waiting for it. Drivers compile many side by side; one by one, on first use, takes several times as long. */
  function hand(thing = G.scene, camera = G.camera, scene = thing) {
    if (small?.samples !== G.quality.msaa) { small?.dispose(); small = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: G.quality.msaa }); } const back = R.getRenderTarget(), fog = scene.fog;
    try { R.setRenderTarget(thing === G.overlay ? null : small); R.compile(thing, camera, scene); R.setRenderTarget(small); scene.fog = null; R.compile(shadows(thing), camera, scene); } catch (e) { console.warn('[warm-up]', e); } scene.fog = fog; R.setRenderTarget(back);
  }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), DARK = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  /** A thing as the shadow maps draw it. three only picks and fills in these materials while it is drawing, so this does the same ahead of time. */
  const shadows = (thing) => ({ traverseVisible() {}, traverse(f) {
    thing.traverse((o) => { const m = o.material; if (!o.isMesh || !o.castShadow || !m || Array.isArray(m)) return; const d = o.customDepthMaterial || depth; d.side = m.shadowSide ?? DARK[m.side]; if (d !== depth) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; } f(Object.create(o, { material: { value: d } })); });
  } });
  /** Wait for the driver, but never for ever. from..to is this wait's share of the progress bar. Drivers that cannot say how far they are make us wait for one shader after another instead. */
  async function settle(ms, from, to) {
    const until = performance.now() + ms, left = () => R.info.programs.filter((p) => !met.has(p)), all = Math.max(1, left().length);
    for (let some = left(); some.length && performance.now() < until; some = left()) {
      const t = performance.now(); let any = false; for (const p of some) if (p.isReady()) { any = true; met.add(p); p.getUniforms(); p.getAttributes(); if (performance.now() - t > 40) break; }
      tell?.(from + (to - from) * (1 - left().length / all)); await nap(any ? 0 : 30);
    }
  }
  /** Draw things (or small groups of them) one by one into a few hidden pixels, in slices short enough for the page to stay alive. Buffers and textures go to the card, and drivers that put off the last of their work do it now. */
  async function touch(scene, camera, list, from, to) {
    const mask = camera.layers.mask, shade = R.shadowMap.needsUpdate, lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o); }); let t = performance.now();
    for (let i = 0; i < list.length; i++) {
      const parts = [list[i]].flat(), all = [...parts, ...lights]; for (const o of all) o.layers.enable(ONLY); camera.layers.set(ONLY); R.shadowMap.needsUpdate = false; R.setRenderTarget(small);
      try { R.render(scene, camera); for (const o of parts) { const p = R.properties.get(o.material).currentProgram; if (p && !drawn.has(p)) { drawn.add(p); sync(); } } } catch (e) { console.warn('[warm-up]', e); }
      R.setRenderTarget(null); camera.layers.mask = mask; for (const o of all) o.layers.disable(ONLY); R.shadowMap.needsUpdate = shade;
      if (performance.now() - t > 40) { tell?.(from + ((to - from) * (i + 1)) / list.length); await nap(0); t = performance.now(); }
    }
  }
  const frustum = new THREE.Frustum(), mat = new THREE.Matrix4(), ahead = new THREE.Vector3();
  /** What a camera has in its picture right now, once the plants have fitted their lists to it. */
  function seen(scene, camera) {
    const list = []; scene.onBeforeRender(R, scene, camera, small); frustum.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); scene.updateMatrixWorld();
    const walk = (o) => { if (!o.visible) return; if (o.material && o.layers.test(camera.layers) && (!o.frustumCulled || frustum.intersectsObject(o))) list.push(o); for (const k of o.children) walk(k); }; walk(scene); return list;
  }

  const world = () => { G.sky.update(0.016); for (const k of ['ground', 'veg', 'creatures', 'humans', 'props', 'wildlife', 'fx']) G[k].update?.(0.016); }, draw = (vm) => { world(); if (vm) G.viewmodel.update(0.016, G.player); R.info.reset(); G.post.render({ vm }); };
  /** Stand where a game begins, looking into the clearing. */
  function stand() { const c = G.camera, p = PLACES.start; c.position.set(p.x, G.terrain.heightAt(p.x, p.z) + 2.2, p.z); c.rotation.set(0, -2.4, 0, 'YXZ'); if (c.fov !== 78) { c.fov = 78; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
  const place = (m, x, y, z) => { m.group.position.set(x, y, z); m.update?.(0.016, { speed: 1, action: 'walk' }); };
  /** Take somebody on for the length of the warm-up: his shaders go to the driver at once. */
  function hire(make) { try { const m = make(); place(m, cast.length * 3, CELLAR, 0); cast.push(m); hand(m.group, G.camera, G.scene); } catch (e) { console.warn('[warm-up]', e); } }

  /** Everything the title shows, and the bull's own head for timing the graphics card. Draws, so the page has to be covered. */
  async function first() {
    let sign = false; const off = G.events.on('title:ready', () => { sign = true; }); stand(); world(); hand(); hand(G.vm.scene, G.vm.camera); hand(G.overlay); G.post.hand?.(); await settle(20000, 0, 0.5);
    await touch(G.scene, G.camera, seen(G.scene, G.camera), 0.5, 0.75); await touch(G.vm.scene, G.vm.camera, seen(G.vm.scene, G.vm.camera), 0.75, 0.8);
    try { draw(true); G.quality.bench(() => draw(true)); } catch (e) { console.error('[warm-up]', e); } tell?.(0.9);
    for (const till = performance.now() + 1200; !sign && G.flow.titleMoose && performance.now() < till; ) await nap(40); off();
    if (G.flow.titleMoose) { G.flow.titleCam(0.016); world(); hand(); await settle(6000, 0.9, 0.95); await touch(G.scene, G.camera, seen(G.scene, G.camera), 0.95, 1); try { draw(false); } catch (e) { console.error('[warm-up]', e); } } log.first = Math.round(performance.now() - t0);
  }

  const frame = () => (hurry || document.hidden ? nap(0) : new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); }));
  /** The cast, one at a time between frames. Each comes up from the cellar for a picture that nobody sees. */
  async function rest() {
    const { spawnGoose } = await import('../actors/goose.js'), animals = ['cow', 'calf', 'wolf', 'bear', 'costume'].map((k) => () => G.creatures.spawn(k)), people = Object.values(HUNTERS).map((d) => () => G.humans.spawn({ ...d.outfit, scale: d.scale, armed: d.weapon !== 'none', weapon: d.weapon }));
    for (const make of [...people, ...animals, () => spawnGoose(G)]) { await frame(); hire(make); } hand(); await settle(30000, 0, 0.6);
    for (let i = 0; i < cast.length && !(hurry && performance.now() - hurry > 600); i++) {
      await frame(); const m = cast[i], c = G.camera, parts = []; G.camera.getWorldDirection(ahead); place(m, c.position.x + ahead.x * 8, c.position.y - 1.2, c.position.z + ahead.z * 8); G.creatures.update?.(0); G.humans.update?.(0); m.group.updateMatrixWorld(true); m.group.traverse((o) => { if (o.material) parts.push(o); });
      await touch(G.scene, c, [parts], 0.6 + (0.4 * i) / cast.length, 0.6 + (0.4 * (i + 1)) / cast.length); m.group.position.y = CELLAR;
    }
    G.quality.hold = false; log.rest = Math.round(performance.now() - t0);
  }

  /** Play was pressed. Whatever is left, and one whole picture from where the game begins, under black: a man and a bull for the shadow maps, a puff of leaves, the places nearby. */
  async function finish() {
    const t = (hurry = performance.now()); await whole; stand(); const p = PLACES.start, c = G.camera.position; G.fx.burst({ x: c.x, y: c.y, z: c.z, n: 4 }); G.props.prepare?.(p.x, p.z, 300); hand(); await settle(8000, 1, 1);
    cast.slice(0, 2).forEach((m, k) => { const a = -2.4 + (k - 0.5) * 0.3, x = p.x - Math.sin(a) * 9, z = p.z - Math.cos(a) * 9; place(m, x, G.terrain.heightAt(x, z), z); });
    try { draw(true); } catch (e) { console.error('[warm-up]', e); } for (const m of cast.splice(0)) m.dispose?.(); G.fx.clear(); small?.dispose(); small = null; log.wait = Math.round(performance.now() - t); log.programs = R.info.programs.length;
  }

  return {
    hand, hire,
    /** Resolves when the title can be shown. The rest goes on behind it. show(0..1) hears how far it is. */
    async start(show) { t0 = performance.now(); tell = show; G.quality.hold = true; const title = first(); begun(title.then(rest).catch((e) => console.warn('[warm-up]', e))); await title; tell = null; },
    /** The graphics context was lost and is back: the shaders and the picture once more. */
    async again(show) { tell = show; hand(); hand(G.vm.scene, G.vm.camera); hand(G.overlay); G.post.hand?.(); await settle(20000, 0, 0.9); draw(G.vm.visible); tell(1); tell = null; },
    /** Resolves when a game can begin. */
    async done(show) { tell = show; await (end ??= finish().catch((e) => console.warn('[warm-up]', e))); },
  };
}
