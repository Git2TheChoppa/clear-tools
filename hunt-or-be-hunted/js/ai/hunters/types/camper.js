// Campers. On holiday, unarmed, delighted. They would like a photo. Then they would like to be somewhere else, preferably inside something.
import { clamp, dist2, yawTo, fwdX, fwdZ } from '../../../core/math.js';
import { PLACES } from '../../../world/layout.js';
import { hold, walkTo } from '../moves.js';
import { scene, seat, brush } from '../calm.js';

const INSIDE = /tent|potty|toilet|outhouse|trailer|truck|suv|van$/i, HOME = PLACES.camp;
const where = (p) => p.pos || p.group?.position || p, width = (p) => (p.half ? Math.max(p.half.x, p.half.z) : p.r || 1.4), single = (p) => /potty|toilet|outhouse/i.test(p.kind);
/** Somewhere with a door, or at least a zip. One to a toilet, three to a tent. */
function shelter(a) {
  let best = null, bd = 42; for (const p of a.H.G.props.list || []) { if (!INSIDE.test(p.kind || '') || p.on === false || p.off || p.gone || p.rolled) continue; const at = where(p), d = dist2(at.x, at.z, a.pos.x, a.pos.z); if (d < bd && a.H.people.filter((q) => q.inside === p).length < (single(p) ? 1 : 3)) { bd = d; best = p; } } return best;
}
const upset = (P, a) => a.dist < 16 && (P.charging || P.speed > 7 || (P.winding && a.dist < 9));

/** At the big fire if it is still where it was, otherwise at one of his own. */
function* cook(a) {
  const { H } = a, big = (H.G.props.list || []).find((t) => t.kind === 'campfire' && !t.off && t.on !== false && dist2(t.x, t.z, a.pos.x, a.pos.z) < 18), y = big ? yawTo(big.x, big.z, a.pos.x, a.pos.z) : a.yaw; if (big && !(yield* walkTo(a, big.x + fwdX(y) * 1.5, big.z + fwdZ(y) * 1.5, 1.3, { near: 0.4, max: 14 }))) return;
  const f = big ? null : H.place('campfire', { x: a.pos.x + fwdX(y) * 1.3, z: a.pos.z + fwdZ(y) * 1.3 }); if (big) a.face = yawTo(a.pos.x, a.pos.z, big.x, big.z); a.act = 'cook'; try { yield* hold(H.G.rng.range(8, 14)); } finally { H.unplace(f); a.face = null; }
}
const FUN = { *dance(a) { a.act = 'dance'; yield* hold(a.H.G.rng.range(5, 9)); }, cook };

export const type = {
  nerve: 0.55, wits: 0.8, busy: false, react: { run: 5, freeze: 2, hide: 1.6, cower: 1, big: 0.4 },
  *calm(a) {
    const { H } = a, G = H.G, R = G.rng; for (;;) {
      if (a.errand) { a.errand = null; yield* brush(a); }
      const from = dist2(a.pos.x, a.pos.z, HOME.x, HOME.z) > 60 && a.dist < 120 ? a.pos : HOME, p = H.nav.spot(from.x + R.range(-17, 17), from.z + R.range(-17, 17), 5); yield* walkTo(a, p.x, p.z, 1.3, { near: 1.5, max: 25, stop: () => a.errand }); if (a.errand) continue; const what = R.chance(0.45) && seat(a) ? 'rest' : R.pick(['dance', 'cook', 'phone', 'selfie', 'beer', 'look', 'sandwich', 'map', 'photo']); if (FUN[what]) { yield* FUN[what](a); a.act = null; } else yield* scene(a, what); yield* hold(R.range(0.3, 1));
    }
  },
  /** Closer, closer, get the antlers in, clo- */
  *alarm(a) {
    const { H } = a, G = H.G, P = G.player, R = G.rng; a.face = 'player'; a.look = 'player'; a.act = 'point'; yield* hold(R.range(0.6, 1.1)); a.act = null;
    if (!a.shy && a.nerve > 0) {
      let t = 0, say = 0.4; const until = R.range(9, 15); while (t < until && !upset(P, a) && a.nerve > 0 && P.alive) { const dt = yield; t += dt; if ((say -= dt) < 0) { say = R.range(3, 5); H.speech.line(a, 'delight', 'talk'); } if (a.dist > 6.5) { a.act = null; a.face = null; a.setGoal(P.pos.x, P.pos.z, 1.9, 5.5); } else { a.goal = null; a.face = 'player'; a.act ??= R.pick(['selfie', 'phone', 'point', 'wave']); } if (a.act === 'selfie') a.face = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z); if (a.sight < 0.05 && a.blind > 3) return; }
      if (t >= until && !upset(P, a)) { a.unaware = true; a.detect = 0; a.huhT = 20; return; }
    }
    yield* stampede(a);
  },
};
/** Every camper for himself. */
export function* stampede(a) {
  const { H } = a, G = H.G, P = G.player, R = G.rng; a.shy = true; a.sureT = G.time + 16; a.look = null; a.face = null; H.speech.line(a, 'run', 'panic'); G.events.emit('hunter:panic', { hunter: a }); a.gait = 'panic'; const s = shelter(a);
  if (s) { const at = where(s), near = width(s) + 0.55; yield* walkTo(a, at.x, at.z, 4.6, { near, max: 14 }); if (dist2(at.x, at.z, a.pos.x, a.pos.z) < near + 1.6) { yield* within(a, s); return; } }
  for (let t = 0; t < 9 && !(t > 3 && a.dist > 45); t += 0.4) { const y = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) + a.side * 0.4; a.setGoal(a.pos.x + fwdX(y) * 10, a.pos.z + fwdZ(y) * 10, 4.6, 0.5); yield* hold(0.4); } a.gait = null; a.goal = null; if (a.nerve <= 0) return void a.go('flee'); a.act = 'cower'; yield* hold(R.range(2, 4)); a.act = null;
  // The cooler, though.
  a.gait = 'sneak'; H.speech.line(a, 'cooler', 'whisper', { delay: 1 }); const c = H.nav.spot(HOME.x + R.range(-10, 10), HOME.z + R.range(-10, 10), 5); if (dist2(c.x, c.z, a.pos.x, a.pos.z) < 90) yield* walkTo(a, c.x, c.z, 1.5, { near: 2, max: 40, stop: () => upset(P, a) }); a.gait = null; a.unaware = true; a.detect = 0; a.huhT = 10;
}
/** Zip closed, light off, breathing loudly. Whatever happens to the tent now happens to them. */
function* within(a, prop) {
  const { H } = a, G = H.G, E = G.events, R = G.rng, at = where(prop); let calm = 0, say = 1.2, knocks = 0, burst = false; a.gait = null; a.goal = null; a.act = 'dive'; yield* hold(0.25); a.act = null;
  a.inside = prop; a.intangible = true; a.perched = true; a.pos.x = at.x; a.pos.z = at.z;
  const offs = [E.on('prop:smash', ({ ref }) => { if (ref === prop && prop.how !== 'vehicle') burst = true; }), E.on('prop:ram', ({ it }) => { const t = it.ref?.thing || it.ref; if (t !== prop) return; if (prop.off || prop.rolled || ++knocks > 1) burst = true; else { say = 3; H.speech.line(a, 'occupied', 'shout', { prio: 72 }); } })];
  try {
    while (calm < 9 && !burst) { const dt = yield; a.detect = Math.min(a.detect, 0.05); calm = a.dist > 18 ? calm + dt : 0; if ((say -= dt) < 0 && a.dist < 16) { say = R.range(4, 7); H.speech.line(a, 'occupied', 'shout'); } }
  } finally { for (const off of offs) off(); a.inside = null; a.intangible = false; a.perched = false; }
  if (burst) return burstOut(a, prop); G.colliders.resolve(a.pos, a.radius); a.unaware = true; a.detect = 0; a.shy = false; a.huhT = 12;
}
/** Through the roof, the flap or the door, each in a slightly different direction. */
function burstOut(a, prop) {
  const { H } = a, G = H.G, P = G.player, at = where(prop), car = prop.how === 'vehicle' || prop.how === 'fixed', y = yawTo(P.pos.x, P.pos.z, at.x, at.z) + G.rng.range(-0.5, 0.5); a.pos.set(at.x, G.terrain.heightAt(at.x, at.z) + (car ? 1.7 : 0.4), at.z); a.settle();
  G.combat.hit(a, { kind: 'prop', power: clamp(P.speed / 16, 0.45, 0.9), dirX: fwdX(y), dirZ: fwdZ(y), up: car ? 1.05 : 0.75 });
}
