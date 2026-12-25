// The flight, the landing, the opinions, the long walk back to the road. Nobody is hurt in any way a doctor would recognise.
import { clamp, dist2, yawTo, fwdX, fwdZ } from '../../core/math.js';
import { ROAD } from '../../world/layout.js';
import { hold, act } from './moves.js';

const HANGS = [16, 28];                                  // seconds before a branch gives up on its own
/** How long a body will be in the air, near enough. */
export const airTime = (b) => clamp((b.vel.y + Math.sqrt(Math.max(0, b.vel.y ** 2 + 19.6 * 1.2))) / 9.81, 0.7, 4.5);
/** MOMMYYYY, stretched to fit the flight. */
export const stretch = (text, secs) => text.replace(/([A-Z])\1{2,}(?=[^A-Z]*$)/, (run, c) => c.repeat(Math.round(clamp(2 + secs * 3.2, 3, 13))));

/** Airborne until physics says otherwise. */
export function* down(a) {
  const { H } = a, G = H.G, R = G.rng; for (let t = 0; !a.rec && t < 0.3;) t += yield; const r = a.rec, b = a.body; if (!r || !b) return void a.vanish();
  // Feet first into the lake is so gentle that physics does not report it. Everybody else would like to know.
  while (!r.landing && !r.done) { track(a, b); if (b.inWater > 0.05) b.onContact?.('water', Math.abs(b.vel.y), null, b); yield; } if (r.landing === 'water') H.gear.hat(a, 0.4); while (!r.done) { track(a, b); yield; } track(a, b);
  if (b.stuck) yield* hung(a, b); else if (r.landing === 'roof') return void (yield* marooned(a, b));
  if (a.flights > 1) return void (yield* staysDown(a, b));
  yield* hold(R.range(1.2, 2.4)); if (b.inWater < 0.1) H.speech.line(a, 'after', 'groan', { prio: 46 }); yield* hold(R.range(0.9, 1.5));
  let x = b.com.x, z = b.com.z; a.model.standUp?.(); a.body = null; const g = a.model.group.position; if (dist2(g.x, g.z, x, z) < 1.5) { x = g.x; z = g.z; } a.pos.set(x, G.terrain.heightAt(x, z), z); a.yaw = a.head = a.model.group.rotation.y; G.colliders.resolve(a.pos, a.radius);
  a.alive = true; a.launchedAt = 0; a.retired = true; a.hidden = true; a.rec = null; a.speed = 0; a.disarm(); a.hp = 1; a.def = a.spent ??= { ...a.def, xp: Math.ceil((a.def.xp || 20) / 3) }; a.go('after');
}
const track = (a, b) => { a.pos.x = b.com.x; a.pos.z = b.com.z; a.pos.y = b.com.y - 0.5; };
/** In a tree, by the trousers. Comes down if you ram it, or when the branch has had enough. */
function* hung(a, b) {
  const { H } = a, G = H.G, R = G.rng; let left = R.range(...HANGS), say = 1.6; a.snagged = b.stuck.it.ref; G.fx.burst({ x: b.com.x, y: b.com.y, z: b.com.z, n: 10, kind: 'leaf', color: [0.5, 0.4, 0.12], size: 0.12, life: 2.5, speed: 1.4, gravity: 0.5, spread: 1 });
  while (a.snagged && (left -= yield) > 0) if ((say -= G.dt) < 0) { say = R.range(6, 10); H.speech.line(a, 'stuck', 'shout', { prio: 44 }); } a.snagged = null;
  b.treeStick = 0; b.stuck = null; b.age = 1; b.push(R.range(-1, 1), 0.4, R.range(-1, 1)); G.fx.burst({ x: b.com.x, y: b.com.y + 0.4, z: b.com.z, n: 12, kind: 'leaf', color: [0.5, 0.4, 0.12], size: 0.12, life: 2.5, speed: 2, gravity: 0.6, spread: 1 }); for (let t = 0; t < 5 && !b.settled;) { track(a, b); t += yield; }
}
/** Twice in one day is enough. This is where he lives now. */
function* staysDown(a, b) { const { H } = a, R = H.G.rng; yield* hold(R.range(1.5, 2.5)); let say = 0; for (let t = 0; ;) { const dt = yield; t += dt; track(a, b); if ((say -= dt) < 0) { say = R.range(9, 15); if (b.inWater < 0.1) H.speech.line(a, 'done', 'groan', { prio: 40 }); } if ((t > 14 && a.dist > 30 && !H.guns.onScreen(a)) || a.dist > 90 || t > 60 && a.dist > 25) return a.vanish(); } }
function* marooned(a, b) { const { H } = a, R = H.G.rng; yield* hold(2); for (;;) { H.speech.line(a, 'roof', 'shout', { prio: 44 }); yield* hold(R.range(8, 13)); if (a.dist > 70 && !H.guns.onScreen(a)) return a.vanish(); } }

/** Up, dusted off, and away toward the nearest road on whatever still bends. */
export function* limp(a) {
  const { H } = a, G = H.G, R = G.rng, P = G.player; if (G.terrain.waterDepthAt(a.pos.x, a.pos.z) > 0.7) yield* paddle(a);
  yield* act(a, 'getup', 1.5); a.limp = a.limp || (R.chance(0.3) ? 'crutches' : 'limp'); yield* hold(0.6); const home = nearestRoad(a.pos.x, a.pos.z, P); let t = 0, said = 5, sorry = 0;
  const gone = () => (t > 12 && a.dist > 60 && !H.guns.onScreen(a)) || a.dist > 125;
  while (!gone()) {
    const near = a.dist < 7 && P.alive; if (near && sorry <= 0 && (P.winding || P.charging || P.speed > 4)) { sorry = 9; a.goal = null; a.face = 'player'; a.act = R.pick(['cower', 'wave', 'freeze']); H.speech.line(a, 'please', 'panic'); yield* hold(1.5); a.act = null; a.face = null; t += 1.5; }
    a.setGoal(home.x, home.z, near ? 2.1 : 1.25, 3); if (a.arrived && t > 8) break; const dt = yield; t += dt; sorry -= dt; if ((said -= dt) < 0) { said = R.range(9, 16); H.speech.line(a, 'after', 'mutter', { prio: 28 }); }
  } a.vanish();
}
/** The lake version. */
function* paddle(a) {
  const { H } = a, G = H.G, T = G.terrain, to = H.nav.dry(a.pos.x, a.pos.z); a.perched = true; a.act = 'panic'; H.speech.line(a, 'swim', 'shout', { prio: 44 }); let say = 5;
  try { for (let t = 0; t < 60 && T.waterDepthAt(a.pos.x, a.pos.z) > 0.75;) { const dt = yield; t += dt; const y = yawTo(a.pos.x, a.pos.z, to.x, to.z); a.yaw = y; a.head = y; a.pos.x += fwdX(y) * 1.15 * dt; a.pos.z += fwdZ(y) * 1.15 * dt; a.pos.y = Math.max(T.heightAt(a.pos.x, a.pos.z), T.waterHeightAt(a.pos.x, a.pos.z) - 1.4 + Math.sin(a.t * 3) * 0.05); a.speed = 1.1; if ((say -= dt) < 0) { say = 7; H.speech.line(a, 'swim', 'shout', { prio: 44 }); } if (a.dist > 130) return; } } finally { a.perched = false; a.act = null; }
}
/** The closest piece of road that is not behind the moose. */
function nearestRoad(x, z, P) { let best = null, bd = 1e9; const pts = ROAD.pts; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) { const px = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * (k / 4), pz = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (k / 4); if (Math.hypot(px, pz) > 445) continue; const d = dist2(px, pz, x, z) + (dist2(px, pz, P.pos.x, P.pos.z) < 14 ? 80 : 0); if (d < bd) { bd = d; best = { x: px, z: pz }; } } return best; }
