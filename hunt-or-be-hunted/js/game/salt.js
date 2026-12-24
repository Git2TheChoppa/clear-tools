// Winter: parked cars are covered in road salt. Lick one twice and it does you good. The third lick is a mistake.
import { fwdX, fwdZ } from '../core/math.js';
import { SALT as W } from '../content/salt.js';
export function createSalt(G) {
  const P = G.player, E = G.events, R = () => G.rng, done = new WeakMap(), at = { x: 1e6, z: 1e6 }; let car = null, stuck = null, look = 0, low = 0, cars = 0, pointed = false, near = [];
  const winter = () => G.run?.season === 1, licks = (c) => done.get(c.thing) || 0;
  /** The parked vehicle right in front of your nose, if any. */
  function find() {
    if (!winter() || P.swim > 0.3) return null; let best = null; const x = P.pos.x + fwdX(P.yaw) * 1.5, z = P.pos.z + fwdZ(P.yaw) * 1.5; near.length = 0; for (const it of G.colliders.query(x, z, 1.1, near) || near) if (it.kind === 'vehicle' && it.ref?.thing?.how === 'vehicle' && !it.ref.thing.rolled) { best = { it, thing: it.ref.thing }; break; } return best;
  }
  const item = {
    at, r: 3, repeat: true, prio: 1, hold: 1.05, action: 'use', label: () => (stuck ? W.pull : W.label(car?.thing.name || 'Car')),
    track() { if (stuck) { at.x = P.pos.x + fwdX(P.yaw) * 0.6; at.z = P.pos.z + fwdZ(P.yaw) * 0.6; return; } if (++look % 8 === 0 || (car && licks(car) > 2)) { car = find(); if (car && licks(car) > 2) car = null; } at.x = car ? P.pos.x + fwdX(P.yaw) : 1e6; at.z = car ? P.pos.z + fwdZ(P.yaw) : 1e6; },
    can: () => !!stuck || (!!car && P.speed < 2.5), tick(dt, k) { low = 0.4; if (stuck) { P.addShake(0.18 + 0.5 * k, 0.12); stuck.pull = k; if (((k * 9) | 0) !== stuck.beat) { stuck.beat = (k * 9) | 0; E.emit('lick:pull', { k }); } } }, done: () => (stuck ? free() : lick()),
  };
  function lick() {
    const c = car, n = licks(c) + 1, p = { x: at.x, y: P.pos.y + 1.2, z: at.z }; done.set(c.thing, n); E.emit('lick', { n, ...p, thing: c.thing }); G.viewmodel.lick?.() ?? G.viewmodel.bite?.(); P.recoil(0.03); P.heal(9); P.stamina = P.maxStamina; G.run.tally ??= {}; G.run.tally.licks = (G.run.tally.licks || 0) + 1; G.progression.addXP(6 + n * 3, 'Road salt');
    if (n === 1) { cars++; G.narrate(R().pick(cars === 1 && !G.save.data.seen.lick ? W.first : W.again), { hold: 5 }); G.save.data.seen.lick = 1; } else if (n === 2) { G.progression.temp.salt = { t: 60, mul: { speed: 1.08, stamina: 0.72 } }; G.progression.recompute(); G.toast(W.toast, { kind: 'salt' }); G.director.progress('salt'); } else stick(c);
  }
  /** Warm tongue, cold truck. */
  function stick(c) {
    stuck = { c, x: P.pos.x, z: P.pos.z, t: 0, pull: 0, beat: -1 }; item.hold = 2.4; P.endCharge?.('stuck'); P.addShake(0.5, 0.3); E.emit('lick:stuck', { x: at.x, z: at.z }); G.narrate(R().pick(W.stuck), { hold: 6 }); const it = c.it; G.director.later(1.4, () => { it.ref.onRam?.({ force: 5.4, nx: fwdX(P.yaw), nz: fwdZ(P.yaw), power: 0.05 }); });
    G.director.later(5.5, () => owner(c));
  }
  function free() { const s = stuck; stuck = null; item.hold = 1.05; car = null; if (!s) return; P.vel.set(-fwdX(P.yaw) * 5.5, 0, -fwdZ(P.yaw) * 5.5); P.recoil(-0.2); P.addShake(0.9, 0.4); G.hitstop(60); E.emit('lick:free', { x: s.x, z: s.z }); G.progression.addXP(25, 'Got his tongue back'); G.director.quiet = -2; G.narrate(R().pick(W.free), { delay: 0.6, hold: 4 }); }
  function owner(c) {
    const D = G.director; if (!D.day || D.day.over) return; const t = c.thing.pos; let s = null; for (let i = 0; i < 12 && !s; i++) { const q = D.clearSpot(t.x, t.z, 12, 30), d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d > 15 && d < 40) s = q; } s ??= D.around(22, 36, 0.5);
    const h = D.spawnHunter({ id: 'rookie', name: 'The owner', extra: true, status: 'waiting', squad: 0 }, s); if (!h) return; G.ai.hunters.hint(h, P.pos.x, P.pos.z); D.later(0.8, () => h.alive && !h.removed && G.say(h, R().pick(W.owner), 'shout'));
  }
  E.on('day:start', () => { stuck = null; car = null; item.hold = 1.05; cars = 0; pointed = false; at.x = at.z = 1e6; G.interact.remove(item); if (winter()) G.interact.add(item); }); E.on('day:end', () => { if (stuck) { stuck = null; item.hold = 1.05; } }); E.on('player:death', () => { stuck = null; item.hold = 1.05; });
  return {
    get stuck() { return !!stuck; },
    update(dt) {
      low = Math.max(0, low - dt); if (low > 0 || stuck) P.lick = 0.62;
      if (stuck) { stuck.t += dt; if (P.charging) P.endCharge('stuck'); P.winding = false; P.windup = 0; const dx = stuck.x - P.pos.x, dz = stuck.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 0.1) { P.pos.x += dx * Math.min(1, dt * 14); P.pos.z += dz * Math.min(1, dt * 14); P.vel.multiplyScalar(0.3); if (d > 0.35) P.addShake(0.25, 0.15); } if (stuck.t > 25 || stuck.c.thing.rolled) free(); }
      // once a winter, the wind brings news
      const D = G.director.day; if (winter() && !pointed && D && D.t > 34 && !P.locked && !G.director.hold && D.t % 1 < 0.05) { let best = null, bd = 260; for (const it of G.colliders.items.values()) if (it.kind === 'vehicle' && it.ref?.thing?.how === 'vehicle' && !licks({ thing: it.ref.thing })) { const d = Math.hypot(it.x - P.pos.x, it.z - P.pos.z); if (d < bd) { bd = d; best = it; } } pointed = true; if (best && bd > 25) E.emit('noise', { x: best.x, z: best.z, label: W.smell }); }
    },
  };
}
