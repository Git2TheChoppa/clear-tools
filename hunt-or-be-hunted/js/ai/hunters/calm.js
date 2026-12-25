// Before they know: walking about with purpose, and all the small business of being outdoors. Patrols drift toward where you were last heard of.
import { clamp, lerp, yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';
import { LAKE } from '../../world/layout.js';
import { hold, walkTo, scan, turnTo, trunk, isTree } from './moves.js';
import { station } from './rack.js';

/** Default life. Leaders wander and stop for things to do; the rest of the party follows. */
export function* stroll(a) {
  const { H } = a, G = H.G, R = G.rng; if (a.rack?.broken) a.pin = a.rack = null; if (a.rack?.up) { yield* hold(R.range(0.1, 0.9)); a.alarm(true); return; }     // word gets round
  if (a.errand === 'brush') { a.errand = null; yield* brush(a); }
  if (a.trip) yield* outing(a);
  let next = R.range(3, 10); const cue = () => a.errand || a.rack?.up;
  for (;;) {
    yield; if (cue()) return; const lead = H.leader(a); if (lead) { yield* follow(a, lead); continue; }
    const pal = H.pal(a); if (pal) { const d = dist2(pal.pos.x, pal.pos.z, a.pos.x, a.pos.z); if (d < 7) H.join(a, pal); else yield* walkTo(a, pal.pos.x, pal.pos.z, a.dist < 90 ? 2 : 5, { near: 4, max: 4, stop: cue }); continue; }
    if (a.squad === 9 && !a.announced && a.dist < 95) { a.announced = true; H.speech.line(a, 'backup', 'shout'); }
    // Where nobody can see it they get a move on. The dawdling is for the audience.
    const p = wayToYou(a), rush = a.rushT > G.time, far = a.dist > 110, pace = a.dist < 60 ? 1.45 : H.guns.onScreen(a) ? (far || rush ? 3.3 : 2.4) : far ? 6 : 3.3; yield* walkTo(a, p.x, p.z, pace, { near: 2.5, max: 34, stop: () => cue() || (next -= G.dt) < 0 });
    if (cue()) return; if (next < 0 && a.dist < 95 && !rush) { next = R.range(9, 19); yield* scene(a, R.weighted(menu(a), (s) => s[1])[0]); }
  }
}
/** Dropped off this morning with a rifle, a rod and a story about the rifle. A noise does not end that, only a moose does. */
function* outing(a) {
  const { HEAD, onDock } = a.H.nav; if (a.trip === 'new') { const x = HEAD.x + (a.H.people.some((q) => q !== a && onDock(q.pos.x, q.pos.z)) ? 0.9 : -0.9); a.trip = 'on'; a.detect = a.sight = 0; a.pos.set(x, a.H.G.terrain.heightAt(x, HEAD.z), HEAD.z); }
  if (onDock(a.pos.x, a.pos.z) && !a.H.leader(a)) yield* scene(a, 'dock'); a.trip = null;
}
/** The next leg of a walk that keeps ending up near you without ever quite heading for you. */
function wayToYou(a) {
  const { H } = a, R = H.G.rng, p = H.G.player.pos, g = (a.hunch ??= { x: p.x + R.range(-60, 60), z: p.z + R.range(-60, 60) }), d = dist2(g.x, g.z, a.pos.x, a.pos.z), y = d > 18 ? yawTo(a.pos.x, a.pos.z, g.x, g.z) + R.range(-0.5, 0.5) : R.range(0, 6.283), n = d > 18 ? Math.min(d, R.range(20, 42)) : R.range(12, 24); return H.nav.spot(a.pos.x + fwdX(y) * n, a.pos.z + fwdZ(y) * n, 7);
}
/** Walk a step behind somebody's shoulder. When they stop for something, join in. */
function* follow(a, lead) {
  const { H } = a, R = H.G.rng, side = a.side; for (let t = 0, say = R.range(1, 25); t < 6 && H.leader(a) === lead;) {
    if (a.errand || a.rack?.up) return; if (a.pin) { station(a, lead, lead.yaw, a.dist > 110 ? 7 : 3.4); if ((say -= H.G.dt) < 0) { say = R.range(20, 40); H.speech.line(a, 'league', 'talk'); } yield; continue; }
    const s = lead.pastime; if (s && lead.act && dist2(a.pos.x, a.pos.z, lead.pos.x, lead.pos.z) < 6) { yield* alongside(a, lead, s); continue; }
    const x = lead.pos.x - fwdX(lead.yaw) * 1.5 - fwdZ(lead.yaw) * 1.3 * side, z = lead.pos.z - fwdZ(lead.yaw) * 1.5 + fwdX(lead.yaw) * 1.3 * side, d = dist2(a.pos.x, a.pos.z, x, z); if (d > 0.9) a.setGoal(x, z, clamp(lead.speed + (d - 1) * 0.5, 0.8, a.dist > 110 ? 7 : 3.4), 0.6); else a.goal = null; t += yield;
  } a.goal = null;
}

// ---------- pastimes ----------
/** What this person might stop for right here: [name, weight]. */
function menu(a) {
  if (a.pin) return [['look', 3], ['map', 3], ['mutter', 3], ['phone', 1]];
  const { H } = a, G = H.G, two = H.party(a).length > 1, tree = trunk(G, a.pos.x, a.pos.z, 9), shore = Math.abs(G.terrain.waterDepthAt(a.pos.x + (LAKE.x - a.pos.x) * 0.06, a.pos.z + (LAKE.z - a.pos.z) * 0.06)) > 0; const m = a.type.menu || [['look', 3], ['phone', 2], ['drink', 1.5], ['map', 1.5], ['mutter', 3], ['boot', 1]];
  const out = m.slice(); if (tree) out.push(['pee', a.type.menu ? 0.5 : 1.6], ['nap', two ? 0 : 0.5]); if (two) out.push(['map', 3], ['argue', 3], ['photo', 2.5], ['coffee', 1.2]); if (shore) out.push(['fish', 1.5]); if (seat(a)) out.push(['rest', 3]); if (!a.fished && H.nav.docked() && dist2(a.pos.x, a.pos.z, H.nav.GATE.x, H.nav.GATE.z) < 40 && !H.people.some((q) => H.nav.onDock(q.pos.x, q.pos.z))) out.push(['dock', 5]); return out;
}
/** Something to sit on that nobody has taken: a log, a bench, a lawn chair. */
const SEATS = /^(log|bench|lawnChair)$/, down = (t) => t.off || t.gone || t.on === false;
export function seat(a) { const { G, people } = a.H; let best = null, bd = 14; for (const t of G.props.list || []) { if (!SEATS.test(t.kind) || down(t)) continue; const d = dist2(t.x, t.z, a.pos.x, a.pos.z); if (d < bd && Math.abs(t.y - G.terrain.heightAt(t.x, t.z)) < 0.25 && !people.some((q) => q.chair === t)) { bd = d; best = t; } } return best; }
const SCENES = {
  *look(a) { a.act = 'binoculars'; a.focus = 0.4; yield* scan(a, a.H.G.rng.range(3, 5)); },
  *phone(a) { a.act = a.H.G.rng.chance(0.5) ? 'call' : 'phone'; a.focus = 0.3; a.H.speech.line(a, 'radio', 'talk', { delay: 1 }); yield* hold(a.H.G.rng.range(4, 6)); },
  *drink(a) { a.act = 'drink'; a.focus = 0.7; yield* hold(2.6); a.H.speech.line(a, 'idle', 'mutter'); },
  *map(a) { a.act = 'map'; a.focus = 0.25; a.H.speech.line(a, 'map', 'talk', { delay: 0.8 }); yield* hold(a.H.G.rng.range(5, 7)); },
  *mutter(a) { a.H.speech.line(a, 'idle', 'mutter'); yield* scan(a, 3); },
  *boot(a) { a.act = 'kneel'; a.focus = 0.4; yield* hold(3); },
  *argue(a) { a.act = null; yield* hold(1); a.act = 'shakefist'; yield* hold(1.6); a.act = null; yield* hold(4); },
  *photo(a) { a.act = 'wave'; a.focus = 0.4; a.H.speech.line(a, 'bush', 'talk', { delay: 0.6 }); yield* hold(4.5); },
  *selfie(a) { a.act = 'selfie'; a.focus = 0.35; a.H.speech.line(a, 'bush', 'talk', { delay: 0.6 }); yield* hold(4); },
  *sandwich(a) { a.act = 'sit'; yield* hold(0.9); a.act = 'sandwich'; a.focus = 0.4; for (let i = 0; i < 2; i++) { yield* hold(a.H.G.rng.range(3, 4.5)); a.H.speech.line(a, 'idle', 'mutter'); } yield* hold(1.5); },
  /** Take a seat and find something for the hands to do. */
  *rest(a) {
    const t = seat(a), { H } = a, R = H.G.rng; if (!t) return void (yield* SCENES.look(a));
    yield* seated(a, t, function* (gone) { a.focus = 0.45; for (let i = R.int(2, 4); i > 0 && !gone(); i--) { yield* hold(R.range(1, 2.5), gone); a.act = R.pick(['beer', 'sandwich', 'drink', 'phone', 'call']); H.speech.line(a, 'idle', 'mutter', { delay: 1 }); yield* hold(R.range(4, 7), gone); a.act = 'sit'; } });
  },
  *beer(a) { a.act = 'beer'; a.focus = 0.5; yield* hold(3); a.H.speech.line(a, 'idle', 'mutter'); yield* hold(1); },
  /** A tree, some privacy, a tune. */
  *pee(a) { const t = trunk(a.H.G, a.pos.x, a.pos.z, 10); if (!t) return; yield* against(a, t); a.act = 'pee'; a.focus = 0.4; a.H.speech.line(a, 'whistle', 'mutter', { delay: 0.6 }); yield* hold(a.H.G.rng.range(4.5, 6.5)); },
  *nap(a) { const t = trunk(a.H.G, a.pos.x, a.pos.z, 10); if (!t) return; yield* against(a, t); a.face = a.yaw + Math.PI; yield* hold(0.8); a.act = 'nap'; a.asleep = true; const n = a.H.G.rng.range(12, 22); for (let t0 = 0; t0 < n;) { if (a.dist < 40) a.H.speech.line(a, 'snore', 'mutter'); const s = a.H.G.rng.range(4, 6); yield* hold(s, () => a.detect > 0.12); t0 += s; if (a.detect > 0.12) break; } a.asleep = false; },
  *fish(a) { const p = a.H.nav.shore(a.pos.x, a.pos.z); if (!p || !(yield* walkTo(a, p.x, p.z, 1.6, { near: 1, max: 20 }))) return; yield* turnTo(a, p.wx, p.wz); yield* angle(a, 3); },
  /** The best seat in the valley, with its back to everything in it. */
  *dock(a) {
    const { HEAD } = a.H.nav; a.fished = true; if (!(yield* walkTo(a, HEAD.x, HEAD.z, 1.8, { near: 1, max: 60 }))) return; yield* walkTo(a, HEAD.x - 1.2, HEAD.z - 1, 1.2, { near: 0.3, max: 5 });
    const t = seat(a), alone = () => a.dist > 210; if (t && (yield* seated(a, t, (gone) => angle(a, 16, () => gone() || alone())))) return; yield* turnTo(a, a.pos.x, a.pos.z - 5); yield* angle(a, 16, alone);
  },
  /** Somebody always brings a tiny pot. */
  *coffee(a) {
    const { H } = a, G = H.G, x = a.pos.x + fwdX(a.yaw) * 1.2, z = a.pos.z + fwdZ(a.yaw) * 1.2; if (H.nav.solid(x, z, 0.8)) return; const f = H.place('campfire', { x, z, yaw: 0 }); a.act = 'sit'; a.focus = 0.6; try { yield* hold(2); for (let i = 0; i < 3; i++) { a.act = 'drink'; yield* hold(2.4); a.act = 'sit'; a.H.speech.line(a, 'idle', 'mutter'); yield* hold(G.rng.range(2, 4)); } } finally { H.unplace(f); }
  },
};
/** Wait for a fish. The fish are waiting for him to leave. */
function* angle(a, n, gone) { const { H } = a, R = H.G.rng; a.act = 'fish'; a.focus = 0.4; for (; n > 0 && !gone?.(); n--) { yield* hold(R.range(4, 6.5), gone); H.speech.line(a, R.chance(0.6) ? 'fish' : 'idle', 'mutter'); } }
/** Back up to a seat, sit down, be busy there, get up again. False if he never got to sit. */
function* seated(a, t, busy) {
  const fx = fwdX(t.yaw), fz = fwdZ(t.yaw), gone = () => down(t); const shuffle = function* (d) { const { x, z } = a.pos; for (let k = 0; k < 1;) { k = Math.min(1, k + (yield) * 2.5); a.pos.x = lerp(x, t.x + fx * d, k); a.pos.z = lerp(z, t.z + fz * d, k); } };
  a.chair = t; try { if (!(yield* walkTo(a, t.x + fx * 0.8, t.z + fz * 0.8, 1.4, { near: 0.35, max: 14, stop: gone }))) return false; a.face = t.yaw; yield* hold(0.7); a.bench(true); a.act = 'sit'; yield* shuffle(0.17); yield* busy(gone); a.bench(false); a.act = null; yield* shuffle(0.8); return true; } finally { a.chair = null; a.bench(false); }
}
/** Do one of the above, then put everything away. */
export function* scene(a, name) { a.goal = null; a.pastime = name; try { yield* hold(0.5); yield* SCENES[name](a); } finally { a.pastime = null; a.act = null; a.focus = 1; a.asleep = false; a.gaze = 0; a.face = null; } yield* hold(0.4); }
/** Stand right in front of a trunk, facing it. */
function* against(a, t) { const y = yawTo(t.x, t.z, a.pos.x, a.pos.z), d = t.r + 0.55; yield* walkTo(a, t.x + fwdX(y) * d, t.z + fwdZ(y) * d, 1.4, { near: 0.35, max: 12 }); yield* turnTo(a, t.x, t.z); }
/** The other half of a scene. */
const PARTNER = { map: 'point', argue: 'shakefist', photo: 'phone', coffee: 'sit', look: 'point', nap: 'phone', pee: null, fish: 'drink', dock: 'beer' };
function* alongside(a, lead, s) {
  if (s === 'rest') return void (yield* SCENES.rest(a)); const { H } = a, at = yawTo(lead.pos.x, lead.pos.z, a.pos.x, a.pos.z), d = s === 'photo' ? 3 : s === 'coffee' ? 2.3 : 1.15; a.goal = null; if (s === 'pee') a.face = lead.yaw + Math.PI; else { yield* walkTo(a, lead.pos.x + fwdX(s === 'photo' || s === 'coffee' ? lead.yaw : at) * d, lead.pos.z + fwdZ(s === 'photo' || s === 'coffee' ? lead.yaw : at) * d, 1.4, { near: 0.3, max: 3, stop: () => !lead.pastime }); a.face = yawTo(a.pos.x, a.pos.z, lead.pos.x, lead.pos.z); }
  a.act = PARTNER[s] ?? null; a.focus = 0.5; if (s === 'map') H.speech.line(a, 'map', 'talk', { delay: 3 }); while (lead.pastime === s && lead.alive && !a.errand) yield; a.act = null; a.face = null; a.focus = 1; yield* hold(H.G.rng.range(0.2, 0.8));
}

// ---------- the big one ----------
/** Walk right past a moose who is pretending to be a tree, and have opinions about the tree. */
export function* brush(a) {
  const { H } = a, G = H.G, R = G.rng, P = G.player, still = () => isTree(G), fx = fwdX(P.yaw), fz = fwdZ(P.yaw), rx = -fz, rz = fx; H.brushT = R.range(20, 32); a.focus = 0.5; a.gait = null;
  const s = (a.pos.x - P.pos.x) * rx + (a.pos.z - P.pos.z) * rz > 0 ? 1 : -1, at = (f, r) => ({ x: P.pos.x + fx * f + rx * r, z: P.pos.z + fz * f + rz * r }); let gap = 3.1; while (gap < 6 && H.nav.solid(at(gap, 0).x, at(gap, 0).z, 0.6)) gap += 0.6;
  const from = at(gap + 2.5, s * 8), mid = at(gap, s * 0.4), to = at(gap + 3, -s * 14), quit = () => !still();
  if (dist2(a.pos.x, a.pos.z, from.x, from.z) > 5 && a.dist > 9 && !(yield* walkTo(a, from.x, from.z, a.dist > 25 ? 2.3 : 1.6, { near: 2.5, max: 30, stop: quit })) && quit()) return;
  if (!(yield* walkTo(a, mid.x, mid.z, 1.25, { near: 0.5, max: 14, stop: quit })) && quit()) return;
  if (R.chance(0.42)) { a.face = P.yaw; a.look = null; yield* hold(0.6); a.act = R.pick(['drink', 'call', 'phone']); H.speech.line(a, 'lean', 'aside', { delay: 0.5 }); yield* hold(R.range(4, 6), quit); }     // his back to you. Entirely undefended
  else { a.face = 'player'; a.look = P.eye; yield* hold(0.8, quit); H.speech.line(a, 'tree', 'aside'); yield* hold(R.range(2.2, 3.2), quit); a.look = null; if (R.chance(0.3)) { a.act = 'selfie'; a.face = P.yaw; yield* hold(2.5, quit); } }
  a.act = null; a.face = null; a.look = null; if (quit()) return; yield* walkTo(a, to.x, to.z, 1.4, { near: 2, max: 16, stop: quit }); a.huhT = 4;
}
