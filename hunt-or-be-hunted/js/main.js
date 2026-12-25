// Boot and main loop. Loads modules with fallbacks, then hands control to game/flow.js.
import * as THREE from 'three';
import { G } from './core/context.js';
import { createInput } from './core/input.js';
import { createQuality } from './core/quality.js';
import { createWarmup } from './core/warmup.js';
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
import { createDaily } from './game/daily.js';
import { createLamps } from './render/lamps.js';
import { lampPool } from './world/props/glow.js';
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

CanvasRenderingContext2D.prototype.roundRect ??= CanvasRenderingContext2D.prototype.rect;                       // Safari before 16: square corners instead of a module that fails to load
const forced = new Set((G.params.get('stub') || '').split(',').filter(Boolean)); if (forced.has('all')) ['sky', 'ground', 'veg', 'creatures', 'humans', 'viewmodel', 'props', 'audio', 'ui', 'hunters', 'moose', 'predators', 'goose', 'wildlife', 'post'].forEach((k) => forced.add(k));
G.content = { HUNTERS, lines };
/** Load the real module, or its stub if it is missing, broken, or switched off with ?stub=name. */
async function load(name, get, stub) {
  const t0 = performance.now(); let inst = null; if (!forced.has(name)) try { inst = await (await get()).create(G); } catch (e) { console.error(`[module ${name}] using the fallback: ${e?.stack || e}`); G.failed.push(name); }
  inst ||= stub(G); (G.bootMs ??= {})[name] = Math.round(performance.now() - t0); return inst;
}
const bootPage = document.getElementById('boot'); const progress = (p, label) => { if (document.getElementById('boot')) globalThis.hobhProgress?.(p, label); return new Promise((r) => setTimeout(r, 0)); };

// ---- timed waits that respect pause, slow motion and headless stepping ----
const tasks = []; G.wait = (s) => new Promise((r) => tasks.push({ t: s, r })); G.waitReal = (s) => new Promise((r) => tasks.push({ t: s, r, real: true })); G.until = (f) => new Promise((r) => tasks.push({ f, r }));
function runTasks(dt, rdt) { for (let i = tasks.length - 1; i >= 0; i--) { const q = tasks[i]; let done = false; if (q.f) { try { done = q.f(); } catch (e) { console.error(e); done = true; } } else done = (q.t -= q.real ? rdt : dt) <= 0; if (done) { tasks.splice(i, 1); q.r(); } } }

async function boot() {
  const canvas = document.getElementById('game'); await progress(0.03, 'Waking up the valley');
  G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); G.renderer.shadowMap.enabled = true; G.renderer.shadowMap.type = THREE.PCFSoftShadowMap; G.renderer.outputColorSpace = THREE.SRGBColorSpace; G.renderer.info.autoReset = false; G.renderer.debug.checkShaderErrors = G.params.has('dev'); // asking the driver what it thought of a shader costs a wait for each one
  G.scene = new THREE.Scene(); G.overlay = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(78, 16 / 9, 0.12, 3200); G.scene.add(G.camera); G.vm = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 16 / 9, 0.02, 12), visible: true };
  installGlobals(G); G.save = createSave(G); G.quality = createQuality(G); G.quality.detect(); const sq = G.save.data.settings.quality; if (sq !== 'auto' && !G.params.has('q')) { Object.assign(G.quality, (await import('./core/quality.js')).TIERS[sq], { tier: sq, auto: false }); }
  G.input = createInput(G, canvas); G.input.sens = G.save.data.settings.sens; G.input.invertY = G.save.data.settings.invertY;
  G.env = { tod: 7, season: 0, night: 0, sunDir: new THREE.Vector3(0.5, 0.5, 0.5), mist: 0.4, rain: 0, snowfall: 0, snowCover: 0, wet: 0, windDir: 0.9, windStrength: 0.3 };
  await progress(0.05, 'Raising the mountains'); G.layout = layout; G.terrain = buildHeightfield(); G.colliders = createColliders(G); G.physics = createPhysics(G); G.sight = (a, b) => sightLine(G, a.x, a.y, a.z, b.x, b.y, b.z);
  G.post = await load('post', () => import('./render/post.js'), stubs.post);
  await progress(0.1, 'Lighting the sky'); G.sky = await load('sky', () => import('./world/sky.js'), stubs.sky); lampPool(G); const warm = G.params.has('nowarm') ? null : createWarmup(G); // from here on the lights are final, so shaders can be compiled
  await progress(0.14, 'Filling the lake'); G.ground = await load('ground', () => import('./world/ground.js'), stubs.ground); warm?.hand();
  await progress(0.26, 'Planting eleven thousand trees'); G.veg = await load('veg', () => import('./world/vegetation.js'), stubs.veg); warm?.hand();
  await progress(0.38, 'Combing the moose'); G.creatures = await load('creatures', () => import('./actors/creatures.js'), stubs.creatures); warm?.hire(() => G.creatures.spawn('bull', { antlers: { size: 1, points: 12, seed: 3 } }));
  await progress(0.44, 'Issuing hunting licences'); G.humans = await load('humans', () => import('./actors/humans.js'), stubs.humans); remember(G.humans);
  await progress(0.47, 'Polishing your antlers'); G.viewmodel = await load('viewmodel', () => import('./actors/viewmodel.js'), stubs.viewmodel); warm?.hand(G.vm.scene, G.vm.camera);
  await progress(0.5, 'Pitching tents'); G.props = await load('props', () => import('./world/props.js'), stubs.props); G.fx = (await import('./render/fx.js')).create(G); G.lamps = createLamps(G); warm?.hand();
  await progress(0.55, 'Tuning the banjo'); G.audio = await load('audio', () => import('./audio/audio.js'), aiStubs.audio); await progress(0.58, 'Feeding the goose. Reluctantly');
  G.player = createPlayer(G); G.progression = createProgression(G); G.combat = createCombat(G); G.interact = createInteract(G);
  G.ai = { hunters: await load('hunters', () => import('./ai/hunters.js'), aiStubs.hunters), moose: await load('moose', () => import('./ai/moose.js'), aiStubs.moose), predators: await load('predators', () => import('./ai/predators.js'), aiStubs.predators), goose: await load('goose', () => import('./ai/goose.js'), aiStubs.goose) };
  G.daily = createDaily(G); G.director = createDirector(G); G.trailcam = createTrailcam(G); G.replay = createReplay(G); G.wildlife = await load('wildlife', () => import('./world/wildlife.js'), aiStubs.wildlife); G.trophies = await load('trophies', () => import('./game/trophies.js'), aiStubs.trophies); G.ui = await load('ui', () => import('./ui/ui.js'), uiStub.create); G.senses = createSenses(G); G.hudModel = createHud(G); G.narrator = createNarrator(G); G.flow = createFlow(G); G.coach = createCoach(G); G.wanted = createWanted(G); G.sites = createSites(G); G.mayor = createMayor(G); G.selfie = createSelfie(G); G.salt = createSalt(G); G.progression.recompute();
  let fit = 0; addEventListener('resize', () => { clearTimeout(fit); fit = setTimeout(G.quality.resize, 80); }); // dragging a window's edge would ask for new buffers a hundred times a second
  registerFood(); G.quality.resize(); G.events.emit('quality', G.quality); globalThis.claude?.hot?.snapshot?.(() => ({ v: 1 }));
  const free = G.params.has('scene'); G.ready = () => (warm ? wait(warm) : null); if (!free) G.flow.run(); await progress(0.64, 'Shaders. It is always shaders'); await warm?.start((k) => progress(0.64 + 0.36 * k)); if (free) await warm?.done();
  await progress(1, 'Ready'); if (G.params.has('dev') || G.params.has('auto')) globalThis.G = G; globalThis.hobhReady?.();
  if (free) (await import('./dev/scene.js')).setup(G); G.input.bot = G.params.has('bot') ? (await import('./dev/bot.js')).createBot(G) : null; G.booted = true;
  survive(canvas, warm); if (!G.params.has('manual')) requestAnimationFrame(tick);
}
/** Bring the loading page back. -> function that takes it away again, or has it admit defeat. */
function cover(text) {
  const page = bootPage?.cloneNode(true); if (!page) return () => {}; document.getElementById('boot')?.remove(); page.classList.remove('done', 'failed'); document.body.append(page); progress(0, text);
  return (failed) => { if (failed) { page.classList.add('failed'); page.querySelector('#boot-label').textContent = failed; } else { page.classList.add('done'); setTimeout(() => page.remove(), 900); } };
}
/** Play was pressed, and all is black. Usually everything is ready by then. If not, the loading page returns until it is. */
async function wait(warm) {
  let away = null, at = 0; const late = setTimeout(() => { away = cover('Getting Gary out of the car'); progress(at); }, 400); covered = true;
  await warm.done((k) => { at = k; progress(k); }); covered = false; clearTimeout(late); away?.();
}
/** Phones drop the graphics context when memory is short or the page was away for long. The game stands still behind the loading page until it is back, then everything that was painted on the card is painted again. */
function survive(canvas, warm) {
  let away = null, late = 0;
  canvas.addEventListener('webglcontextlost', () => { covered = true; G.input.releaseAll(); if (G.state !== 'title') G.flow.saveRun(); away = cover('The picture fell off the wall. Hanging it back up'); late = setTimeout(() => away('The picture will not stay up'), 12000); });
  canvas.addEventListener('webglcontextrestored', () => setTimeout(async () => { clearTimeout(late); G.events.emit('context:restored'); await warm?.again((k) => progress(k)).catch((e) => G.fault('warm-up', e)); covered = false; away?.(); if (G.state === 'play' && !G.input.bot) openPause(); }));
}
/** People remember what they look like and what they last did, so the replay can cast a double. */
function remember(H) { const spawn = H.spawn; H.spawn = (o = {}) => { const m = spawn.call(H, o); if (!m) return m; m.spec = o; m.last = {}; const up = m.update; m.update = (dt, st = {}) => { const l = m.last; l.action = st.action; l.speed = st.speed; l.aimYaw = st.aimYaw; l.aimPitch = st.aimPitch; l.mood = st.mood; return up.call(m, dt, st); }; return m; }; }
/** Plants are edible: a chewing interactable that follows whichever edible is nearest to the muzzle, so that a bush behind you never hides the one you are looking at. */
function registerFood() { let e = null; const at = { x: 0, z: 0 }; const P = G.player, names = { willow: 'willow', aspen: 'aspen shoots', fireweed: 'fireweed', lily: 'water lily', birch: 'dwarf birch', berry: 'blueberries', apple: 'fermented apples', mushroom: 'suspicious mushroom', pondweed: 'pondweed', lichen: 'lichen' }; const low = { willow: 0.35, aspen: 0.35, birch: 0.7, fireweed: 0.75, lily: 0.8, pondweed: 0.8, berry: 1.05, lichen: 1.2, apple: 1.3, mushroom: 1.3 }; let due = 0; G.interact.add({ at, r: 3, repeat: true, hold: 0.62, eat: true, label: () => 'Eat ' + (names[e?.kind] || e?.kind || 'plants'), track: () => { if (G.time > due || e?.amount <= 0.05) { due = G.time + 0.1; e = G.veg.nearestEdible(P.pos.x - Math.sin(P.yaw) * 1.2, P.pos.z - Math.cos(P.yaw) * 1.2, 1.8) || G.veg.nearestEdible(P.pos.x, P.pos.z, 3); } at.x = e ? e.x : 1e6; at.z = e ? e.z : 1e6; P.eatLow = low[e?.kind] ?? 0.6; }, can: () => !!e && (P.swim < 0.5 || e.kind === 'lily' || e.kind === 'pondweed'), done: () => { const a = G.veg.bite(e, 0.34); if (a > 0) { G.viewmodel.bite?.(); G.events.emit('eat', { kind: e.kind, amount: a * 3, x: e.x, y: e.y, z: e.z }); } } }); const keep = G.interact.clear; const food = [...G.interact.list][0]; G.interact.clear = () => { keep(); G.interact.add(food); for (const w of layout.WALLOWS) G.interact.add({ x: w.x, z: w.z, r: w.r, label: 'Roll in the mud', hold: 1.4, can: () => (w.used ?? -1) !== G.director.day, done: () => { w.used = G.director.day; G.viewmodel.splatter?.('mud', 1); G.events.emit('wallow', { w }); } }); }; G.interact.clear(); }

let last = 0, covered = false, held = 1;
/** One picture. None are drawn while a page covers everything: whoever put it there needs the time. */
function tick(now) { requestAnimationFrame(tick); if (covered) { last = 0; return; } const rdt = Math.min(0.1, last ? (now - last) / 1000 : 0.016), t = performance.now(); last = now; G.step(rdt); G.quality.tick(rdt, (performance.now() - t) / 1000); }
/** Everything that moves, in slices of simulated time short enough for a charge at forty kilometres an hour. In this order. */
const SLICE = [
  ['player', (h) => G.player.update(h)], ['scene', (h) => G.player.locked?.update?.(h)], ['interact', (h) => G.interact.update(h)], ['director', (h) => G.director.update(h)],
  ['hunters', (h) => G.ai.hunters.update(h)], ['moose', (h) => G.ai.moose.update(h)], ['predators', (h) => G.ai.predators.update(h)], ['actors', everybody],
  ['physics', (h) => G.physics.update(h)], ['combat', (h) => G.combat.update(h)], ['progression', (h) => G.progression.update(h)], ['replay', (h) => G.replay.record(h)],
], crowd = [];
function everybody(h) { for (const a of G.actors) crowd.push(a); for (const a of crowd) if (!a.removed) try { a.update(h); } catch (e) { G.fault('actor ' + (a.def?.id || a.kind), e); } crowd.length = 0; }
/** Once per frame while playing. */
const FRAME = [
  ['trailcam', () => G.trailcam.update()], ['senses', (dt) => G.senses.update(dt)], ['hud', (dt) => G.hudModel.update(dt)], ['coach', (dt) => G.coach.update(dt)], ['wanted', (dt) => G.wanted.update(dt)],
  ['sites', () => G.sites.update()], ['selfie', (dt) => G.selfie.update(dt)], ['salt', (dt) => G.salt.update(dt)],
];
/** Before every picture, and the picture. */
const PICTURE = [
  ['sky', (dt) => G.sky.update(dt)], ['ground', (dt) => G.ground.update?.(dt)], ['veg', (dt) => G.veg.update?.(dt)], ['creatures', (dt) => G.creatures.update?.(dt)], ['humans', (dt) => G.humans.update?.(dt)], ['props', (dt) => G.props.update?.(dt)],
  ['wildlife', (dt) => G.wildlife.update?.(dt)], ['senses', (dt) => G.senses.draw(dt)], ['fx', (dt) => G.fx.update(dt)], ['lamps', () => G.lamps.update(G.rdt)], ['viewmodel', (dt) => { if (G.vm.visible) G.viewmodel.update(G.state === 'play' && dt < G.rdt * 0.6 && !G.replay.stage ? G.rdt * 0.6 : dt, G.replay.stage?.ghost || G.player); }],
  ['audio', () => G.audio.update?.(G.rdt)], ['ui', () => G.ui.update(G.rdt)], ['post', () => G.post.update?.(G.rdt)], ['picture', picture], ['replay', () => G.replay.capture()],
], UNSEEN = [['sky', (dt) => G.sky.update(dt)], ['ui', () => G.ui.update(G.rdt)]];
function picture() { G.renderer.info.reset(); const room = !G.replay.stage && G.flow.room; if (room?.scene) G.post.render({ scene: room.scene, camera: room.camera, vm: false, overlay: false }); else G.post.render(); }
const attempt = (name, f, dt) => { try { f(dt); } catch (e) { G.fault(name, e); } }, run = (list, dt) => { for (const [name, f] of list) attempt(name, f, dt); };

/** Advance the whole game by rdt real seconds. render:false makes it a fast headless simulation step. If one part throws, the others still get their turn. */
G.step = (rdt, { render = !G.noRender } = {}) => {
  G.frame++; G.rdt = rdt; G.real += rdt; G.input.begin();
  if (G._slow) { const s = G._slow; if (!(G._stop > 0)) s.t += rdt; G.timeScale = s.t < s.hold ? s.scale : s.t < s.hold + s.ease ? s.scale + (1 - s.scale) * ((s.t - s.hold) / s.ease) ** 2 : 1; if (s.t >= s.hold + s.ease) G._slow = null; } else G.timeScale = 1;
  held = G._tempo !== undefined ? Math.min(held, Math.max(G._tempo, held - rdt * 9)) : Math.min(1, held + rdt * 4.5); if (G._tempo > held) held = Math.min(G._tempo, held + rdt * 4.5); G._tempo = undefined; G.timeScale = Math.min(G.timeScale, held);
  let dt = rdt * G.timeScale; if (G._stop > 0) { G._stop -= rdt; dt *= 0.04; } const playing = G.state === 'play'; if (G.replay.stage) dt = G.replay.update(rdt); else if (!playing && G.state !== 'title' && G.state !== 'mounted') dt = 0; G.dt = dt; G.rate = rdt > 0 ? dt / rdt : 1; G.time += dt; const uc = G.u.uClock.value; uc[0] = G.time; uc[1] = G.real; uc[2] = G.env.night; uc[3] = G.player.sniff;
  if (playing && G.input.pressed('pause') && !G.player.locked?.noPause) openPause(); if (playing && G.input.pressed('map')) openMap();
  if (playing && G.state === 'play') { const n = Math.max(1, Math.ceil(dt / 0.034 - 0.001)); for (let i = 0; i < n; i++) { if ((G.input.spent = i > 0)) G.input.look.x = G.input.look.y = 0; run(SLICE, dt / n); } G.input.spent = false; run(FRAME, dt); }
  else if (G.state === 'title') attempt('title', G.flow.titleCam, rdt); else if (G.state === 'modal' && !G.replay.stage) attempt('player', G.player._sync, 0);
  runTasks(playing ? dt : 0, rdt); attempt('flow', G.flow.update, dt); run(render ? PICTURE : UNSEEN, dt); G.input.end();
};
async function openPause() { if (G.state !== 'play') return; G.state = 'modal'; G.input.enabled = false; G.input.releaseAll(); G.input.unlock(); const r = await G.ui.pause(); if (r === 'quit') { G.flow.quit = true; G.director.finish(); G.state = 'play'; return; } G.state = 'play'; G.input.enabled = true; G.input.lock(); }
async function openMap() { if (G.state !== 'play' || !G.ui.map) return; G.state = 'modal'; G.input.releaseAll(); await G.ui.map(); G.state = 'play'; }
G.events.on('input:unlock', () => { if (G.state === 'play' && !G.input.bot) openPause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.input.bot) openPause(); });
boot().catch((e) => { G.bootError = String(e?.stack || e); globalThis.G = G; console.error('[boot]', e); globalThis.hobhFail?.(e); });
