// Shaders and buffers, made ready in two goes. First what the title shows. Then everybody and everything else, behind the title,
// so the wait happens while the player picks a name, and nothing has to compile in the middle of the first charge.
import * as THREE from 'three';
import { PLACES } from '../world/layout.js';
import { HUNTERS } from '../content/hunters.js';

const nap = (ms) => new Promise((r) => setTimeout(r, ms)), CELLAR = -700; // metres. Deep under the valley: in the scene, so lights and fog apply, but in nobody's picture

export function createWarmup(G) {
  const R = G.renderer, parallel = R.extensions.has('KHR_parallel_shader_compile'), t0 = performance.now(), log = (G.compiled = { first: 0, rest: 0, wait: 0, programs: 0 }); const cast = [], jobs = []; let small = null, hurry = false, end = null, tell = null, begun; const whole = new Promise((r) => { begun = r; });
  const since = () => Math.round(performance.now() - t0), linked = () => { const p = R.info.programs; let n = 0; for (const q of p) if (q.isReady()) n++; return n / Math.max(1, p.length); };

  /** Hand every shader of a thing to the graphics driver without waiting for it. Drivers compile many side by side; one by one, on first use, takes several times as long. */
  function ask(thing, camera, scene = null) {
    small ||= new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }); const back = R.getRenderTarget();
    try { R.setRenderTarget(thing === G.overlay ? null : small); if (parallel) jobs.push(R.compileAsync(thing, camera, scene).catch(() => {})); else R.compile(thing, camera, scene); } catch (e) { console.warn('[warm-up]', e); } R.setRenderTarget(back);
  }
  const frustum = new THREE.Frustum(), mat = new THREE.Matrix4();
  /** The same for whatever the camera has in its picture right now. */
  function askSeen() {
    const c = G.camera; frustum.setFromProjectionMatrix(mat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); G.scene.updateMatrixWorld();
    const walk = (o) => { if (!o.visible) return; if (o.material && o.layers.test(c.layers) && (!o.frustumCulled || frustum.intersectsObject(o))) ask(o, c, G.scene); for (const k of o.children) walk(k); }; walk(G.scene);
  }
  /** Wait for the driver, but never for ever. from..to is this wait's share of the progress bar. */
  async function settle(ms, from, to) { let open = true; const all = Promise.allSettled(jobs.splice(0)).then(() => { open = false; }), until = performance.now() + ms; while (open && performance.now() < until) { tell?.(from + (to - from) * linked()); await Promise.race([all, nap(60)]); } }

  const world = () => { G.sky.update(0.016); for (const k of ['ground', 'veg', 'creatures', 'humans', 'props', 'wildlife', 'fx']) G[k].update?.(0.016); }, draw = (vm) => { world(); if (vm) G.viewmodel.update(0.016, G.player); R.info.reset(); G.post.render({ vm }); };
  /** Stand where a game begins, looking into the clearing. */
  function stand() { const c = G.camera, p = PLACES.start; c.position.set(p.x, G.terrain.heightAt(p.x, p.z) + 2.2, p.z); c.rotation.set(0, -2.4, 0, 'YXZ'); if (c.fov !== 78) { c.fov = 78; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
  const place = (m, x, y, z) => { m.group.position.set(x, y, z); m.update?.(0.016, { speed: 1, action: 'walk' }); };

  /** Everything the title shows, and the bull's own head for timing the graphics card. Draws, so the page has to be covered. */
  async function first() {
    let sign = false; const till = performance.now() + 1600; const off = G.events.on('title:ready', () => { sign = true; }); stand(); world(); askSeen(); ask(G.vm.scene, G.vm.camera); ask(G.overlay, G.camera); await settle(20000, 0, 0.9);
    try { draw(true); G.quality.bench(() => draw(true)); } catch (e) { console.error('[warm-up]', e); }
    while (!sign && G.flow.titleMoose && performance.now() < till) await nap(40); off(); if (G.flow.titleMoose) { G.flow.titleCam(0.016); world(); askSeen(); await settle(6000, 0.9, 1); try { draw(false); } catch (e) { console.error('[warm-up]', e); } } log.first = since();
  }

  /** The cast, one at a time between frames. */
  async function rest() {
    ask(G.scene, G.camera); const { spawnGoose } = await import('../actors/goose.js'), animals = ['bull', 'cow', 'calf', 'wolf', 'bear', 'costume'].map((k) => () => G.creatures.spawn(k, k === 'bull' ? { antlers: { size: 1, points: 12, seed: 3 } } : {})), people = Object.values(HUNTERS).map((d) => () => G.humans.spawn({ ...d.outfit, scale: d.scale, armed: d.weapon !== 'none', weapon: d.weapon }));
    const all = [...animals, () => spawnGoose(G), ...people]; for (const make of all) {
      tell?.((0.8 * cast.length) / all.length); await (hurry || document.hidden ? nap(0) : new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 24)); setTimeout(r, 400); }));
      try { const m = make(); place(m, cast.length * 3, CELLAR, 0); cast.push(m); ask(m.group, G.camera, G.scene); } catch (e) { console.warn('[warm-up]', e); }
    }
    ask(G.scene, G.camera); await settle(30000, 0.8, 1); G.quality.hold = false; log.rest = since();
  }

  /** Whatever is left, and one picture of everybody, so buffers and textures are on the card too. Covered by black. */
  async function finish() {
    const t = performance.now(); hurry = true; await whole; G.fx.burst({ x: G.camera.position.x, y: G.camera.position.y, z: G.camera.position.z, n: 4 }); stand(); const p = PLACES.start;
    for (let i = 0; i < cast.length; i += 9) {
      const some = cast.slice(i, i + 9); some.forEach((m, k) => { const a = -2.4 + (k - 4) * 0.13, d = 8 + (k % 3) * 2, x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d; try { place(m, x, G.terrain.heightAt(x, z), z); } catch { /* not worth a word */ } });
      try { draw(true); } catch (e) { console.error('[warm-up]', e); } for (const m of some) m.group.position.y = CELLAR; tell?.(1); await nap(0);
    }
    for (const m of cast.splice(0)) m.dispose?.(); G.fx.clear(); small?.dispose(); small = null; log.wait = Math.round(performance.now() - t); log.programs = R.info.programs.length;
  }

  return {
    /** Resolves when the title can be shown. The rest goes on behind it. show(0..1) hears how far it is. */
    async start(show) { tell = show; G.quality.hold = true; const title = first(); begun(title.then(rest).catch((e) => console.warn('[warm-up]', e))); await title; tell = null; },
    /** Resolves when a game can begin. */
    async done(show) { tell = show; await (end ??= finish().catch((e) => console.warn('[warm-up]', e))); },
  };
}
