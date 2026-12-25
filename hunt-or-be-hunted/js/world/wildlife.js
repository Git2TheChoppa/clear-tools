// Everything small and alive. Nothing in here matters to the game: it notices you, gets out of the way, and complains. All of it is drawn by
// wildlife/troupe.js in one call; each species keeps itself near whoever is watching and hands its puppets back when nobody is.
import { RNG, smooth } from '../core/math.js';
import { createTroupe } from './wildlife/troupe.js';
import { loons, ducks, brood, beaver, frogs, trout } from './wildlife/water.js';
import { geese, ravens, finches, bats, owl } from './wildlife/sky.js';
import { hares, squirrels, fox } from './wildlife/ground.js';
import { jay } from './wildlife/jay.js';
import { butterflies, dragonflies, mosquitoes } from './wildlife/insects.js';

const TIER = { low: { many: 0.35, detail: 0.4 }, medium: { many: 0.65, detail: 0.7 }, high: { many: 1, detail: 1 }, ultra: { many: 1.15, detail: 1.35 } };

export function create(G) {
  // Its own dice: what the animals do must never change what the game does.
  const T = G.terrain, P = G.player, rng = new RNG(41), troupe = createTroupe(G, 96), found = [];
  const W = {
    G, T, P, rng, troupe, t: 0, season: 0, day: 1, night: 0,
    /** 0..1: the sun is getting low; the sun is on the horizon. Either end of the day. */
    low: 0, dusk: 0, many: 1, white: false, snow: 0, cold: false,
    /** The camera, and you (only while you are playing). */
    eye: { x: 0, y: 0, z: 0, yaw: 0 }, you: { x: 0, z: 0, yaw: 0, speed: 0, here: false, wet: false },
    take: (kind) => troupe.take(kind), give: (a) => troupe.give(a),
    far: (x, z) => (W.you.here ? Math.hypot(x - P.pos.x, z - P.pos.z) : 1e9), away: (a) => W.far(a.x, a.z),
    level(x, z) { const h = T.waterHeightAt(x, z); return h > -100 ? h : T.heightAt(x, z); }, floor: (x, z) => Math.max(T.heightAt(x, z), T.waterDepthAt(x, z) > 0 ? T.waterHeightAt(x, z) : -99),
    ripple(x, z, k) { if (Math.hypot(x - W.eye.x, z - W.eye.z) < 110) G.ground.splash?.(x, z, k); },
    call(kind, a, mood, level = 1) { G.events.emit('wild:call', { kind, mood, level, x: a.x, y: a.y, z: a.z }); },
    /** Nothing solid within r, and dry. */
    clear(x, z, r) { if (x * x + z * z > 452 * 452 || T.waterDepthAt(x, z) > 0.1) return false; found.length = 0; G.colliders.query(x, z, r, found); for (const it of found) if (!it.soft) return false; return true; },
    /** A random spot min..max metres from the camera, inside a cone around the view that widens as it runs out of luck. */
    place({ min, max, cone, tries, ok }) { for (let i = 0; i < tries; i++) { const a = W.eye.yaw + rng.range(-1, 1) * (cone + (Math.PI - cone) * (i / tries) ** 2), r = rng.range(min, max), x = W.eye.x - Math.sin(a) * r, z = W.eye.z - Math.cos(a) * r; if (x * x + z * z < 460 * 460 && ok(x, z)) return { x, z }; } return null; },
    /** Trees with nothing growing on the first few metres of trunk, so that you can see who is on it. */
    bare: (t) => t.kind !== 'black' && t.kind !== 'apple' && (t.kind !== 'spruce' || t.h > 17.5) && t.h > 6,
    /** A standing tree lo..hi metres away, preferably in view. */
    tree(lo, hi, ok) { const s = W.place({ min: lo, max: hi, cone: 0.7, tries: 9, ok: (x, z) => (W.got = W.nearTree(x, z, 4, ok)) !== null }); return s && W.got; },
    nearTree(x, z, r, ok) { found.length = 0; G.colliders.query(x, z, r, found); let best = null, least = 1e9; for (const it of found) { const t = it.kind === 'tree' ? it.ref || it : null; if (!t || t.standing === false || !(t.h > 0) || (ok && !ok(t))) continue; const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < least) { least = d; best = t; } } return best; },
  };
  const bird = jay(W), sky = { geese: geese(W), ravens: ravens(W), finches: finches(W), bats: bats(W), owl: owl(W) }, water = { loons: loons(W), ducks: ducks(W), brood: brood(W), beaver: beaver(W), frogs: frogs(W), trout: trout(W) }, land = { hares: hares(W), squirrels: squirrels(W), fox: fox(W) }, bugs = { butterflies: butterflies(W), dragonflies: dragonflies(W), mosquitoes: mosquitoes(W) };
  const cast = { jay: bird, ...sky, ...water, ...land, ...bugs }, all = Object.values(cast), clear = () => { for (const s of all) s.clear(); };

  // ---------- what frightens them ----------
  const scare = (x, z, r, why) => { for (const s of all) s.scare(x, z, r, why); }, E = G.events;
  E.on('bullet:fire', ({ ox, oz }) => scare(ox, oz, 130, 'shot')); E.on('player:bellow', () => scare(P.pos.x, P.pos.z, 60, 'bellow')); E.on('thunder', () => scare(W.eye.x, W.eye.z, 20, 'thunder'));
  E.on('tree:ram', (e) => scare(e.tree.x, e.tree.z, 30, 'ram')); E.on('tree:fall', (e) => scare(e.tree.x, e.tree.z, 40, 'fall')); E.on('car:alarm', (e) => scare(e.x, e.z, 70, 'alarm')); E.on('wolf:howl', (e) => scare(e.x, e.z, 25, 'howl'));
  E.on('player:charge:start', () => scare(P.pos.x, P.pos.z, 22, 'charge')); E.on('launch:start', (rec) => { scare(P.pos.x, P.pos.z, 34, 'launch'); if (rec.actor?.kind === 'hunter') sky.ravens.audience(rec); });
  E.on('season', () => { W.stale = true; }); E.on('day:start', () => { W.stale = true; });
  const tune = () => { const q = TIER[G.quality.tier] || TIER.high; W.many = q.many; troupe.setDetail(q.detail); }; E.on('quality', tune); tune();

  return {
    cast, troupe,
    /** {kind, side, t} while somebody is sitting on your antlers, else null. */
    get perched() { return bird.perched; },
    update(dt) {
      const e = G.env, c = G.camera, m = c.matrixWorld.elements; if (G.flow?.room || !(m[12] + m[14] < 1e6)) return; dt = Math.min(dt, 0.1); W.t += dt;
      Object.assign(W.eye, { x: m[12], y: m[13], z: m[14], yaw: Math.atan2(m[8], m[10]) }); const y = W.you, here = G.state === 'play' && P.alive; y.here = here; y.x = P.pos.x; y.z = P.pos.z; y.yaw = P.yaw; y.speed = here ? P.speed : 0; y.wet = here && T.waterDepthAt(P.pos.x, P.pos.z) > 0.15; W.eye.speed = y.speed;
      W.season = e.season; W.night = e.night; W.day = 1 - e.night; const sun = G.sky.elevation ?? 9 - 15 * e.night; W.low = smooth(14, 7, sun); W.dusk = smooth(7, 1, sun) * (1 - smooth(-6, -12, sun)); W.white = e.snowCover > 0.35; W.cold = W.white || W.season === 1; if (W.stale) { W.stale = false; clear(); }
      if (dt > 0) for (const s of all) s.update(dt); troupe.look(c); troupe.draw();
    },
    clear,
  };
}
