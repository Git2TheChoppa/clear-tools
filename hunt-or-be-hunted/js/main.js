// Boot and main loop. Loads modules with fallbacks, then hands control to game/flow.js.
import * as THREE from 'three';
import { G } from './core/context.js';
import { createInput } from './core/input.js';
import { createQuality } from './core/quality.js';
import { createSave } from './core/save.js';
import { createColliders, sightLine } from './core/colliders.js';
import { buildHeightfield } from './world/heightfield.js';
import * as layout from './world/layout.js';
import { createPhysics } from './world/physics.js';
import { installGlobals } from './render/globals.js';
import { createPlayer } from './game/player.js';
import { createCombat } from './game/combat.js';
import { createProgression } from './game/progression.js';
import { createInteract } from './game/interact.js';
import { createDirector } from './game/director.js';
import { createTrailcam } from './game/trailcam.js';
import { createReplay } from './game/replay.js';
import { createSenses } from './game/senses.js';
import { createHud } from './game/hud.js';
import { createNarrator } from './game/narrator.js';
import { createCoach } from './game/coach.js';
import { createFlow } from './game/flow.js';
import { createWanted } from './game/wanted.js';
import { createSites } from './game/sites.js';
import { createMayor } from './game/mayor.js';
import { createSelfie } from './game/selfie.js';
import { createSalt } from './game/salt.js';
import { stubs } from './stubs/visual.js';
import * as aiStubs from './stubs/ai.js';
import * as uiStub from './stubs/ui.js';
import { HUNTERS } from './content/hunters.js';
import * as lines from './content/lines.js';

const forced = new Set((G.params.get('stub') || '').split(',').filter(Boolean)); if (forced.has('all')) ['sky', 'ground', 'veg', 'creatures', 'humans', 'viewmodel', 'props', 'audio', 'ui', 'hunters', 'moose', 'predators', 'goose', 'wildlife', 'post'].forEach((k) => forced.add(k));
G.content = { HUNTERS, lines };
/** Load the real module, or its stub if it is missing, broken, or switched off with ?stub=name. */
async function load(name, get, stub) {
  const t0 = performance.now(); let inst = null; if (!forced.has(name)) try { inst = await (await get()).create(G); } catch (e) { console.error(`[module ${name}] using the fallback: ${e?.stack || e}`); G.failed.push(name); }
  inst ||= stub(G); (G.bootMs ??= {})[name] = Math.round(performance.now() - t0); return inst;
}
const progress = (p, label) => { globalThis.hobhProgress?.(p, label); return new Promise((r) => setTimeout(r, 0)); };

// ---- timed waits that respect pause, slow motion and headless stepping ----
const tasks = []; G.wait = (s) => new Promise((r) => tasks.push({ t: s, r })); G.waitReal = (s) => new Promise((r) => tasks.push({ t: s, r, real: true })); G.until = (f) => new Promise((r) => tasks.push({ f, r }));
function runTasks(dt, rdt) { for (let i = tasks.length - 1; i >= 0; i--) { const q = tasks[i]; let done = false; if (q.f) { try { done = q.f(); } catch (e) { console.error(e); done = true; } } else done = (q.t -= q.real ? rdt : dt) <= 0; if (done) { tasks.splice(i, 1); q.r(); } } }

async function boot() {
  const canvas = document.getElementById('game'); await progress(0.03, 'Waking up the valley');
  G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); G.renderer.shadowMap.enabled = true; G.renderer.shadowMap.type = THREE.PCFSoftShadowMap; G.renderer.outputColorSpace = THREE.SRGBColorSpace; G.renderer.info.autoReset = false;
  G.scene = new THREE.Scene(); G.overlay = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(78, 16 / 9, 0.12, 3200); G.scene.add(G.camera); G.vm = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 16 / 9, 0.02, 12), visible: true };
  installGlobals(G); G.save = createSave(G); G.quality = createQuality(G); G.quality.detect(); const sq = G.save.data.settings.quality; if (sq !== 'auto' && !G.params.has('q')) { Object.assign(G.quality, (await import('./core/quality.js')).TIERS[sq], { tier: sq, auto: false }); }
  G.input = createInput(G, canvas); G.input.sens = G.save.data.settings.sens; G.input.invertY = G.save.data.settings.invertY;
  G.env = { tod: 7, season: 0, night: 0, sunDir: new THREE.Vector3(0.5, 0.5, 0.5), mist: 0.4, rain: 0, snowfall: 0, snowCover: 0, wet: 0, windDir: 0.9, windStrength: 0.3 };
  await progress(0.08, 'Raising the mountains'); G.layout = layout; G.terrain = buildHeightfield(); G.colliders = createColliders(G); G.physics = createPhysics(G); G.sight = (a, b) => sightLine(G, a.x, a.y, a.z, b.x, b.y, b.z);
  G.post = await load('post', () => import('./render/post.js'), stubs.post);
  await progress(0.2, 'Lighting the sky'); G.sky = await load('sky', () => import('./world/sky.js'), stubs.sky);
  await progress(0.3, 'Filling the lake'); G.ground = await load('ground', () => import('./world/ground.js'), stubs.ground);
  await progress(0.42, 'Planting eleven thousand trees'); G.veg = await load('veg', () => import('./world/vegetation.js'), stubs.veg);
  await progress(0.62, 'Combing the moose'); G.creatures = await load('creatures', () => import('./actors/creatures.js'), stubs.creatures);
  await progress(0.72, 'Issuing hunting licences'); G.humans = await load('humans', () => import('./actors/humans.js'), stubs.humans); remember(G.humans);
  await progress(0.8, 'Polishing your antlers'); G.viewmodel = await load('viewmodel', () => import('./actors/viewmodel.js'), stubs.viewmodel);
  await progress(0.86, 'Pitching tents'); G.props = await load('props', () => import('./world/props.js'), stubs.props); G.fx = (await import('./render/fx.js')).create(G);
  await progress(0.92, 'Tuning the banjo'); G.audio = await load('audio', () => import('./audio/audio.js'), aiStubs.audio);
  G.player = createPlayer(G); G.progression = createProgression(G); G.combat = createCombat(G); G.interact = createInteract(G);
  G.ai = { hunters: await load('hunters', () => import('./ai/hunters.js'), aiStubs.hunters), moose: await load('moose', () => import('./ai/moose.js'), aiStubs.moose), predators: await load('predators', () => import('./ai/predators.js'), aiStubs.predators), goose: await load('goose', () => import('./ai/goose.js'), aiStubs.goose) };
  G.director = createDirector(G); G.trailcam = createTrailcam(G); G.replay = createReplay(G); G.wildlife = await load('wildlife', () => import('./world/wildlife.js'), aiStubs.wildlife); G.trophies = await load('trophies', () => import('./game/trophies.js'), aiStubs.trophies); G.ui = await load('ui', () => import('./ui/ui.js'), uiStub.create); G.senses = createSenses(G); G.hudModel = createHud(G); G.narrator = createNarrator(G); G.flow = createFlow(G); G.coach = createCoach(G); G.wanted = createWanted(G); G.sites = createSites(G); G.mayor = createMayor(G); G.selfie = createSelfie(G); G.salt = createSalt(G); G.progression.recompute();
  registerFood(); addEventListener('resize', () => G.quality.resize()); G.quality.resize(); G.events.emit('quality', G.quality); globalThis.claude?.hot?.snapshot?.(() => ({ v: 1 }));
  await progress(0.95, 'Shaders. It is always shaders'); if (!G.params.has('nowarm')) await warmUp();
  await progress(1, 'Ready'); if (G.params.has('dev') || G.params.has('auto')) globalThis.G = G; globalThis.hobhReady?.();
  if (G.params.has('scene')) (await import('./dev/scene.js')).setup(G); else G.flow.run(); G.input.bot = G.params.has('bot') ? (await import('./dev/bot.js')).createBot(G) : null; G.booted = true;
  if (!G.params.has('manual')) requestAnimationFrame(tick);
}
/** Show every kind of animal and person to the graphics card once, so shaders compile now and not in the middle of the first charge. */
async function warmUp() {
  const { spawnGoose } = await import('./actors/goose.js');
  const c = G.camera, p = layout.PLACES.start, y = G.terrain.heightAt(p.x, p.z); let i = 0; const draw = () => { G.sky.update(0.016); for (const k of ['ground', 'veg', 'creatures', 'humans', 'props']) G[k].update?.(0.016); G.viewmodel.update(0.016, G.player); G.fx.update(0.016); G.renderer.info.reset(); G.post.render(); };
  const stage = (make) => { const cast = []; for (const f of make) try { const m = f(), a = -2.4 + ((i % 9) - 4) * 0.13, d = 8 + (i++ % 3) * 2, x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d; m.group.position.set(x, G.terrain.heightAt(x, z), z); m.update?.(0.016, { speed: 1, action: 'walk' }); cast.push(m); } catch (e) { console.warn('warm-up', e); } try { draw(); } catch (e) { console.error('warm-up', e); } for (const m of cast) m.dispose?.(); };
  const animals = ['bull', 'cow', 'calf', 'wolf', 'bear', 'costume'].map((k) => () => G.creatures.spawn(k, k === 'bull' ? { antlers: { size: 1, points: 12, seed: 3 } } : {})).concat(() => spawnGoose(G)), people = Object.values(HUNTERS).map((d) => () => G.humans.spawn({ ...d.outfit, scale: d.scale, armed: d.weapon !== 'none', weapon: d.weapon }));
  c.position.set(p.x, y + 2.2, p.z); c.rotation.set(0, -2.4, 0, 'YXZ'); c.updateMatrixWorld(); G.fx.burst({ x: p.x + 6, y: y + 1.5, z: p.z + 6, n: 4 }); await compileAll([...animals, ...people]); stage([]); await progress(0.97);
  stage(animals); await progress(0.985);
  stage(people); G.fx.clear(); await progress(0.99); G.quality.bench(draw);
}
/** Hand every shader to the graphics driver at once and wait without freezing the page. Drivers compile them side by side; one by one, on first use, takes several times as long. */
async function compileAll(make) {
  const cast = [], R = G.renderer, rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }), t0 = performance.now(); for (const f of make) try { cast.push(f()); } catch (e) { console.warn('warm-up', e); }
  try { for (const m of cast) m.update?.(0.016, { speed: 1, action: 'walk' }); G.sky.update(0.016); const ask = R.extensions.has('KHR_parallel_shader_compile') ? (s, c) => R.compileAsync(s, c) : (s, c) => R.compile(s, c); R.setRenderTarget(rt); const jobs = [ask(G.scene, G.camera), ask(G.vm.scene, G.vm.camera)]; R.setRenderTarget(null); jobs.push(ask(G.overlay, G.camera)); await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 20000))]); } catch (e) { console.warn('warm-up', e); }
  R.setRenderTarget(null); for (const m of cast) m.dispose?.(); rt.dispose(); G.compiled = { ms: Math.round(performance.now() - t0), programs: R.info.programs.length };
}
/** People remember what they look like and what they last did, so the replay can cast a double. */
function remember(H) { const spawn = H.spawn; H.spawn = (o = {}) => { const m = spawn.call(H, o); if (!m) return m; m.spec = o; m.last = {}; const up = m.update; m.update = (dt, st = {}) => { m.last.action = st.action; m.last.speed = st.speed; return up.call(m, dt, st); }; return m; }; }
/** Plants are edible: a chewing interactable that follows whichever edible is nearest. */
function registerFood() { let e = null; const at = { x: 0, z: 0 }; const P = G.player, names = { willow: 'willow', aspen: 'aspen shoots', fireweed: 'fireweed', lily: 'water lily', birch: 'dwarf birch', berry: 'blueberries', apple: 'fermented apples', mushroom: 'suspicious mushroom', pondweed: 'pondweed', lichen: 'lichen' }; const low = { willow: 0.35, aspen: 0.35, birch: 0.7, fireweed: 0.75, lily: 0.8, pondweed: 0.8, berry: 1.05, lichen: 1.2, apple: 1.3, mushroom: 1.3 }; let tick = 0; G.interact.add({ at, r: 3, repeat: true, hold: 0.62, eat: true, label: () => 'Eat ' + (names[e?.kind] || e?.kind || 'plants'), track: () => { if (++tick % 6 === 0 || !e || e.amount <= 0.05) e = G.veg.nearestEdible(P.pos.x, P.pos.z, 3); at.x = e ? e.x : 1e6; at.z = e ? e.z : 1e6; P.eatLow = low[e?.kind] ?? 0.6; }, can: () => !!e && (P.swim < 0.5 || e.kind === 'lily' || e.kind === 'pondweed'), done: () => { const a = G.veg.bite(e, 0.34); if (a > 0) { G.viewmodel.bite?.(); G.events.emit('eat', { kind: e.kind, amount: a * 3, x: e.x, y: e.y, z: e.z }); } } }); const keep = G.interact.clear; const food = [...G.interact.list][0]; G.interact.clear = () => { keep(); G.interact.add(food); for (const w of layout.WALLOWS) G.interact.add({ x: w.x, z: w.z, r: w.r, label: 'Roll in the mud', hold: 1.4, can: () => (w.used ?? -1) !== G.director.day, done: () => { w.used = G.director.day; G.viewmodel.splatter?.('mud', 1); G.events.emit('wallow', { w }); } }); }; G.interact.clear(); }

let last = 0;
function tick(now) { requestAnimationFrame(tick); const rdt = Math.min(0.1, last ? (now - last) / 1000 : 0.016); last = now; try { G.step(rdt); } catch (e) { if (!G._err) console.error('[frame]', e); G._err = (G._err || 0) + 1; } }
/** Advance the whole game by rdt real seconds. render:false makes it a fast headless simulation step. */
G.step = (rdt, { render = !G.noRender } = {}) => {
  G.frame++; G.rdt = rdt; G.real += rdt; G.input.begin();
  if (G._slow) { const s = G._slow; s.t += rdt; G.timeScale = s.t < s.hold ? s.scale : s.t < s.hold + s.ease ? s.scale + (1 - s.scale) * ((s.t - s.hold) / s.ease) ** 2 : 1; if (s.t >= s.hold + s.ease) G._slow = null; } else G.timeScale = 1;
  let dt = rdt * G.timeScale; if (G._stop > 0) { G._stop -= rdt; dt *= 0.04; } const playing = G.state === 'play'; if (G.replay.stage) dt = G.replay.update(rdt); else if (!playing && G.state !== 'title' && G.state !== 'mounted') dt = 0; G.dt = dt; G.time += dt; const uc = G.u.uClock.value; uc[0] = G.time; uc[1] = G.real; uc[2] = G.env.night; uc[3] = G.player.sniff;
  if (playing && G.input.pressed('pause') && !G.player.locked?.noPause) openPause(); if (playing && G.input.pressed('map')) openMap();
  if (playing && G.state === 'play') { const n = dt > 0.034 ? Math.ceil(dt / 0.034) : 1, h = dt / n; for (let i = 0; i < n; i++) { G.player.update(h); G.player.locked?.update?.(h); G.interact.update(h); G.director.update(h); G.ai.hunters.update(h); G.ai.moose.update(h); G.ai.predators.update(h); for (const a of G.actors.slice()) if (!a.removed) a.update(h); G.physics.update(h); G.combat.update(h); G.progression.update(h); G.replay.record(h); if (i < n - 1) { G.input.look.x = G.input.look.y = 0; } } G.trailcam.update(); G.senses.update(dt); G.hudModel.update(dt); G.coach.update(dt); G.wanted.update(dt); G.sites.update(); G.selfie.update(dt); G.salt.update(dt); }
  else if (G.state === 'title') G.flow.titleCam(rdt); else if (G.state === 'modal' && !G.replay.stage) G.player._sync(0);
  runTasks(playing ? dt : 0, rdt); G.flow.update();
  if (render) { G.sky.update(dt); G.ground.update?.(dt); G.veg.update?.(dt); G.creatures.update?.(dt); G.humans.update?.(dt); G.props.update?.(dt); G.wildlife.update?.(dt); G.senses.draw(dt); G.fx.update(dt); if (G.vm.visible) G.viewmodel.update(dt, G.player); G.audio.update?.(rdt); G.ui.update(rdt); G.post.update?.(rdt); G.renderer.info.reset(); const room = G.flow.room; if (room?.scene) G.post.render({ scene: room.scene, camera: room.camera, vm: false, overlay: false }); else G.post.render(); G.replay.capture(); G.quality.tick(rdt); }
  else { G.sky.update(dt); G.ui.update(rdt); }
  G.input.end();
};
async function openPause() { if (G.state !== 'play') return; G.state = 'modal'; G.input.enabled = false; G.input.releaseAll(); G.input.unlock(); const r = await G.ui.pause(); if (r === 'quit') { G.flow.quit = true; G.director.finish(); G.state = 'play'; return; } G.state = 'play'; G.input.enabled = true; G.input.lock(); }
async function openMap() { if (G.state !== 'play' || !G.ui.map) return; G.state = 'modal'; G.input.releaseAll(); await G.ui.map(); G.state = 'play'; }
G.events.on('input:unlock', () => { if (G.state === 'play' && !G.input.bot) openPause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.input.bot) openPause(); });
boot().catch((e) => { G.bootError = String(e?.stack || e); globalThis.G = G; console.error('[boot]', e); globalThis.hobhFail?.(e); });
