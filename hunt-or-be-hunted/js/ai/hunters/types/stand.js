// Two-Beer Terry. Five metres up a stout trunk with a cooler and a long view. You cannot reach him. You can reach the trunk.
import { clamp, dist2, yawTo, fwdX, fwdZ, wrapPi } from '../../../core/math.js';
import { hold, scan, trunk } from '../moves.js';
import { stroll } from '../calm.js';
import { alarm, search } from '../hunt.js';

const SEAT = 5, HARD = 7, LEAVES = 0.1;                  // metres up; force of a ram that he takes personally; how much of you he has to see before he shoots through the rest

/** The seat of the stand prop near (x, z) if the world has one, or a spot on the trunk where one would be. */
function seat(G, s) {
  const it = (G.props.list || []).find((p) => p.kind === 'stand' && dist2(p.x ?? p.group?.position.x ?? 1e6, p.z ?? p.group?.position.z ?? 1e6, s.x, s.z) < 3), at = it?.seat; if (at) return { x: at.x, y: at.y, z: at.z, yaw: at.yaw ?? it.yaw ?? 0, prop: it };
  const yaw = it?.yaw ?? yawTo(s.x, s.z, 0, 0); return { x: s.x + fwdX(yaw) * 0.72, y: G.terrain.heightAt(s.x, s.z) + SEAT, z: s.z + fwdZ(yaw) * 0.72, yaw, prop: it };
}
const can = (a, x = 0, z = 0) => a.H.gear.toss('can', { x: a.pos.x + fwdX(a.yaw) * 0.4, y: a.pos.y + 1.2, z: a.pos.z + fwdZ(a.yaw) * 0.4 }, { x, y: 1.6, z });

export const type = {
  nerve: 9, stoic: true, eyes: 130, wits: 1.1, aim: 0.55, bite: 1.6, range: [0, 130], busy: true, react: { freeze: 3, run: 2, throw: 1 }, menu: [['beer', 5], ['nap', 1.5], ['mutter', 2]],
  setup(a, o) { a.shakes = 0; if (!o.stand) return; const s = seat(a.H.G, o.stand); a.seat = s; if (s.prop) s.prop.occupied = true; a.perched = true; a.trunk = o.stand; a.pos.set(s.x, s.y, s.z); a.yaw = s.yaw; a.idle = 'sit'; a.eyeH = 1.2; },
  gone(a) { if (a.seat?.prop) a.seat.prop.occupied = false; },
  tick(a, dt) { a.shakes = Math.max(0, a.shakes - dt * 0.02); if (!a.seat || !a.alive || a.retired) return; a.perched = true; if (a.seat.prop?.broken && !a.clinging && a.next !== 'stagger') { if (a.unaware) a.alarm(true); a.go('stagger'); } },
  *calm(a) {
    if (!a.seat) return void (yield* stroll(a)); const { H } = a, R = H.G.rng; a.yaw = a.seat.yaw; yield* hold(R.range(0, 3));
    for (;;) {
      a.act = 'beer'; yield* hold(2.6); H.speech.line(a, 'idle', 'mutter', { delay: 0.3 }); a.act = null; if (R.chance(0.4)) can(a, R.range(-2, 2), R.range(-2, 2));
      for (let i = 0; i < 3; i++) { const y = a.seat.yaw + R.range(-1.5, 1.5); while (Math.abs(wrapPi(y - a.yaw)) > 0.05) a.yaw += clamp(wrapPi(y - a.yaw), -1.6, 1.6) * (yield); yield* scan(a, R.range(2, 3.5)); }
      if (R.chance(0.3)) { a.act = 'nap'; a.asleep = true; for (let i = R.int(2, 4); i-- && a.detect < 0.12;) { H.speech.line(a, 'snore', 'mutter'); yield* hold(R.range(4, 5.5), () => a.detect > 0.12); } a.asleep = false; a.act = null; }
    }
  },
  *alarm(a) {
    if (!a.seat) return void (yield* alarm(a)); const { H } = a, G = H.G, P = G.player, R = G.rng; let cans = 0; a.face = 'player'; yaw(a); yield* hold(0.7);
    for (;;) {
      if (H.engaged() || a.sight < LEAVES) { yield* scan(a, 1, () => a.sight > LEAVES && !H.engaged()); yaw(a); continue; }
      if (a.dist < 6) { a.act = 'wave'; if (++cans === 2) H.speech.line(a, 'runup', 'talk', { prio: 54 }); else if (R.chance(0.35)) H.speech.line(a, 'below', 'talk'); yield* hold(0.3); const t = 0.9, c = can(a); c.body.setVelocity((P.pos.x - a.pos.x) / t, 0.5, (P.pos.z - a.pos.z) / t, 6, 3, 9); a.act = null; yield* hold(R.range(1.6, 2.6)); continue; }
      const r = yield* aimed(a); if (r === 'fired') yield* H.guns.reload(a); else yield* hold(0.4);
    }
  },
  /** Nobody climbs down to look for a noise. That is what the binoculars are for. */
  *search(a) { if (!a.seat) return void (yield* search(a)); const { H } = a, R = H.G.rng; a.act = 'binoculars'; for (let i = 0; i < 2; i++) { const y = yawTo(a.pos.x, a.pos.z, a.clue.x, a.clue.z) + R.range(-0.2, 0.2); while (Math.abs(wrapPi(y - a.yaw)) > 0.05) a.yaw += clamp(wrapPi(y - a.yaw), -1.6, 1.6) * (yield); yield* scan(a, R.range(2, 3)); } a.act = null; H.speech.line(a, 'nothing', 'talk'); a.detect = Math.min(a.detect, 0.1); a.huhT = 6; },
  /** Whoever shakes the tree, shakes Terry. The first good one costs him his seat, the next one costs him the tree. */
  rammed(a, force) {
    if (!a.seat) return; const { H } = a, R = H.G.rng, P = H.G.player; can(a, R.range(-1, 1), R.range(-1, 1)); if (a.unaware) { a.asleep = false; a.alarm(true); }
    a.shakes += force >= HARD ? 1 : 0.45; if (!a.clinging && a.shakes < 1.6) { H.speech.line(a, 'ram', 'alert'); a.go('stagger'); return; }
    const p = a.seat.prop, l = a.dist || 1; if (p) p.occupied = false; if (!p?.broken) p?.fall?.((a.pos.x - P.pos.x) / l, (a.pos.z - P.pos.z) / l); H.knock(a, clamp(force / 22, 0.3, 0.7));
  },
  *stagger(a) { if (a.seat?.prop?.broken) return void (yield* cling(a)); a.act = 'panic'; a.open = true; yield* hold(1.3, () => a.seat?.prop?.broken); a.act = 'freeze'; yield* hold(0.7, () => a.seat?.prop?.broken); a.open = false; },
  hit(a, h) { if (a.seat && h.kind !== 'tree' && h.kind !== 'body' && h.kind !== 'bullet') return { absorb: true }; },
};
/** The seat has left without him. He has the trunk, the trunk has him, and it is a long way to the car. */
function* cling(a) {
  const { H } = a, { G } = H, R = G.rng, t = a.trunk, r = trunk(G, t.x, t.z, 1)?.r ?? 0.34, y = yawTo(a.pos.x, a.pos.z, t.x, t.z), d = r + 0.24, top = a.pos.y; const ground = () => G.terrain.heightAt(a.pos.x, a.pos.z);
  a.clinging = true; a.open = true; a.act = 'climb'; a.yaw = a.head = y; if (a.armed) { a.gun = H.gear.toss('rifle', { x: a.pos.x, y: top + 1, z: a.pos.z }, { x: R.range(-1.5, 1.5), y: 1.5, z: R.range(-1.5, 1.5) }); a.disarm(); } H.speech.line(a, 'cling', 'panic', { prio: 78 });
  const x0 = a.pos.x, z0 = a.pos.z; for (let k = 0; k < 1;) { k = Math.min(1, k + (yield) / 0.3); a.pos.x = x0 + (t.x - fwdX(y) * d - x0) * k; a.pos.z = z0 + (t.z - fwdZ(y) * d - z0) * k; a.pos.y = top - 0.9 * k * k; }
  // Hangs on for a while, slipping. Then all the way down, slowly, with his eyes shut.
  for (let i = 0; i < 4; i++) { yield* hold(R.range(2.6, 3.8)); const to = a.pos.y - 0.45; while (a.pos.y > to) a.pos.y -= 2.4 * (yield); if (i % 2) H.speech.line(a, 'cling', 'shout'); }
  H.speech.line(a, 'slide', 'shout'); while (a.pos.y > ground() + 0.05) a.pos.y = Math.max(ground(), a.pos.y - 1.5 * (yield)); a.clinging = a.open = false; if (a.seat.prop) a.seat.prop.occupied = false; a.seat = a.trunk = null; a.perched = false; a.idle = a.act = null; a.eyeH = 1.62; a.nerve = 0.4;
}
/** He is sitting down, so the swivel is done here and not by the legs. */
const yaw = (a) => { const P = a.H.G.player; a.yaw += wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw); };
function* aimed(a) { const s = a.H.guns.shot(a, { turn: false, seen: LEAVES }); let r = s.next(); while (!r.done) { const dt = yield, P = a.H.G.player, e = wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw); a.yaw += clamp(e, -3 * dt, 3 * dt); r = s.next(dt); } return r.value; }
