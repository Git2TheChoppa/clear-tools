// The duel, refereed: who is in it, whose day it is, what the HUD shows, and what it costs. ai/moose/rival.js moves the other bull,
// ai/moose/lock.js runs the wrestling. One duel at a time.
//   phases: stare -> strut -> charge (free movement) -> lock -> won | lost.   truce = he is busy with somebody who interrupted
//   edge -1..1 is the momentum of the free fight: 1 = he has had enough. It decides how the lock starts.
import { clamp, damp, fwdX, fwdZ, wrapPi } from '../core/math.js';
import { RIVAL } from '../content/moose.js';
import { BULL } from '../ai/moose/lines.js';
import { bearing, dist, heading } from '../ai/moose/body.js';
import { createLock } from '../ai/moose/lock.js';
import { might } from '../ai/moose/wrestle.js';

const rackCm = (size) => 60 + 62 * size;
export const FLOOR = 12;          // rivals never take you below this much health

export function create(G, K, shot) {
  const P = G.player, E = G.events, lock = createLock(G, K, shot);
  const hud = { phase: 'stare', name: '', title: '', level: 1, you: { mass: 0, rack: 0 }, them: { mass: 0, rack: 0 }, push: 0, balance: 0, opening: 0, surge: 0, braced: false, tape: [] };
  const F = { rival: null, phase: null, t: 0, edge: 0, near: 0, far: 0, wet: 0, said: 0, cool: 0, wins: 0, truced: false, lock }; let surge = 0, zoom = 0, tip = 0, owed = null, bodies = new WeakSet();

  const phase = (p) => { F.phase = p; F.t = 0; hud.phase = p === 'strut' || p === 'truce' ? 'charge' : p; };
  /** Can this bull start something now? */
  F.free = (a) => !F.phase && !P.locked && P.alive && !a.gone && G.time > F.cool && !G.court?.cow && !G.director?.hold;
  /** Rivals report how far a wind-up has got; it decays by itself. */
  F.wind = (k) => { surge = Math.max(surge, k); };
  const ratio = (a) => might(P.mass, P.rack, P.mods.launch) / (might(a.rival.mass, rackCm(a.rival.size)) * (1 + 0.05 * ((a.rival.level || 1) - 1)));

  function begin(a) {
    F.rival = a; F.edge = a.bruise; F.near = F.d0 = dist(a, P); F.far = F.wet = F.said = 0; F.truced = false; surge = 0; const r = a.rival, you = Math.round(P.mass), rack = Math.round(P.rack);
    Object.assign(hud, { name: a.name, title: a.title || '', level: r.level || 1, push: F.edge, balance: 0, opening: 0, surge: 0, braced: false }); hud.you.mass = you; hud.you.rack = rack; hud.them.mass = Math.round(r.mass); hud.them.rack = Math.round(rackCm(r.size)); hud.them.points = r.points; hud.tape = [['Weight', you + ' kg', hud.them.mass + ' kg'], ['Rack', rack + ' cm', hud.them.rack + ' cm']]; if (a.habit.tape) hud.tape.push(a.habit.tape); G.hud.fight = hud;
  }
  /** He has seen you. Nobody is fighting yet: come closer, bellow or charge to accept, or walk away. */
  F.challenge = (a) => {
    if (!F.free(a)) return false; begin(a); phase('stare'); a.start('stare'); a.side = Math.sign(wrapPi(a.yaw - heading(a, P))) || 1; E.emit('fight:challenge', { rival: a }); G.coach?.tip('rival', 7, 2); return true;
  };
  F.accept = (how) => {
    const a = F.rival; if (!a || (F.phase !== 'stare' && F.phase !== 'strut')) return; G.coach?.did('rival'); E.emit('fight:start', { rival: a, how });
    if (how === 'charge' || how === 'hit') { phase('charge'); if (how === 'charge') a.resume(0.1); } else { phase('strut'); a.start('strut'); if (how === 'bored') a.talk(BULL.bored, { force: true }); }
  };
  const over = () => { const a = F.rival; F.rival = null; F.phase = null; F.cool = G.time + 4; G.hud.fight = null; surge = 0; return a; };
  /** You left before (or during) it. */
  function leave(ran) {
    const a = F.rival, mid = F.phase === 'charge'; a.talk(ran || mid ? BULL.flee : BULL.insult, { force: true, far: 120 }); G.coach?.did('rival'); over(); a.calm = G.time + 45; a.stop(); if (mid) { a.bruise = Math.max(0, a.bruise * 0.5); E.emit('fight:lose', { rival: a, fled: true }); }
  }

  // ---------- blows ----------
  /** Do his antlers touch you, head or rump? w = half width of the sweep. */
  F.reach = (a, w) => {
    if (P.locked || !P.alive || Math.abs(P.pos.y - a.pos.y) > 2.4) return false; const fx = fwdX(a.yaw), fz = fwdZ(a.yaw), W = w * (0.82 + 0.2 * (a.rival.size || 1));
    for (let b = 0; b < 1.8; b += 0.85) { const x = P.pos.x - fwdX(P.yaw) * b - a.pos.x, z = P.pos.z - fwdZ(P.yaw) * b - a.pos.z, s = x * fx + z * fz; if (s > 0 && s < 2.75 * a.scale && Math.abs(x * -fz + z * fx) < W) return true; } return false;
  };
  /** He got to you. Face him and it is antler on antler; anything else hurts. k = how much run-up he had. */
  F.contact = (a, k) => { if (a !== F.rival || F.phase !== 'charge') return; const yaw = P.charging ? P.chargeYaw : P.yaw; if (Math.abs(wrapPi(heading(P, a) - yaw)) < 0.9 && P.swim < 0.5) clash(a, k); else gore(a, k); };
  /** He went past close enough to part your hair. */
  F.dodged = (a, d) => { E.emit('fight:dodge', { rival: a, d }); G.slowmo(0.35, 0.22, 0.45); G.shake(0.5, 0.35); G.progression.addXP(8, 'Sidestep'); a.tired = Math.min(1, a.tired + 0.1); F.edge = clamp(F.edge + 0.04, -1, 0.95); };
  function gore(a, k) {
    const lv = a.rival.level || 1, fx = fwdX(a.yaw), fz = fwdZ(a.yaw); harm(a, (9 + 2 * lv) * (0.4 + 0.6 * k)); P.endCharge('hit'); P.vel.x = fx * (4 + 6 * k); P.vel.z = fz * (4 + 6 * k); if (k > 0.5) { P.vy = 3.4; P.grounded = false; } P.stun = Math.max(P.stun, 0.35 + 0.45 * k); G.shake(0.5 + 0.8 * k, 0.5); P.recoil(0.08 * k, 0); G.hitstop(60 + 60 * k); if (k > 0.5) G.slowmo(0.35, 0.25, 0.4);
    K.dust(P.pos.x, P.pos.z, 12 * k + 4, 0.9, 2.6); score(-(0.1 + 0.13 * k)); if (F.phase !== 'charge') return; a.again = a.again && k > 0.9; a.set('overshoot', 0.5); if (G.rng.chance(0.4)) K.later(0.7, () => a.talk(a.rival.taunt || RIVAL.win), a);
  }
  /** Never the thing that kills you. */
  const harm = (a, dmg) => { const d = Math.min(dmg, (P.hp - FLOOR) / Math.max(1, P.mods.armor || 1)); if (d > 0.5) P.hurt(d, { from: a.pos, by: a, kind: 'antler' }); };
  const score = (d) => { F.edge = clamp(F.edge + d, -1, 1); if (F.phase !== 'charge') return; if (F.edge >= 1) win(); else if (F.edge <= -1) lose(); };

  /** combat.js calls this through the rival's onHit for everything that lands on him. */
  F.hit = (a, h) => {
    const mine = h.by === P, k = clamp(h.power ?? 0.5, 0, 1.2), out = { launch: false };
    if (a.state === 'flee' || a.state === 'thrown') { a.kx += h.dirX * 4; a.kz += h.dirZ * 4; K.dust(a.pos.x, a.pos.z, 6); return out; }
    if (h.kind === 'body') a.talk(BULL.bodyHit, { force: true });
    if (!F.phase) {                                                          // nobody was fighting. Somebody is now
      if (!mine || P.locked) { a.kx += h.dirX * 3; a.kz += h.dirZ * 3; return out; }
      begin(a); a.start('stagger', 1); E.emit('fight:challenge', { rival: a }); E.emit('fight:start', { rival: a, how: 'ambush' }); phase('charge'); if (h.kind !== 'body') a.talk(BULL.ambush, { force: true }); a.anger = 0.5; land(a, h, 0.2 + 0.2 * k); return out;
    }
    if (a !== F.rival) return out; if (F.phase === 'truce') { a.talk(BULL.betray, { force: true }); F.resume(); } if (F.phase === 'stare' || F.phase === 'strut') F.accept('hit'); if (F.phase !== 'charge') return out;
    const open = a.open(), front = bearing(a, P) < 0.95 && !open; if (h.kind === 'charge' && front && mine) { if (a.habit.flinch && G.rng.chance(0.4)) { a.talk(a.habit.says.flinch, { force: true }); a.set('flinch', 1); } else { clash(a, 0); return out; } }
    const pull = Math.pow(clamp(ratio(a), 0.4, 2.2), 0.4), g = h.kind === 'charge' ? (open ? 0.4 + 0.26 * k : front ? 0.24 : 0.17 + 0.12 * k) * pull : h.kind === 'body' ? 0.35 : h.kind === 'kick' ? (open ? 0.2 : 0.11) : open ? 0.11 : 0.05; land(a, h, g); return out;
  };
  function land(a, h, g) {
    const big = g > 0.15; a.kx = h.dirX * (big ? 11 : 2.6) / a.heavy; a.kz = h.dirZ * (big ? 11 : 2.6) / a.heavy; if (big && h.by === P && P.charging) { P.endCharge('hit'); P.vel.multiplyScalar(0.15); } a.speed *= big ? 0.1 : 0.6; K.dust(a.pos.x, a.pos.z, big ? 14 : 5, big ? 0.9 : 0.5, 2.2); if (big) K.stars(a); a.voice('grunt');
    if (big || !(a.state === 'charge' || a.state === 'paw' || a.state === 'hook')) a.set('stagger', big ? 1.05 : 0.4); if (big && G.rng.chance(0.55)) K.later(0.5, () => a.talk(RIVAL.stagger), a); a.anger = Math.min(1, a.anger + g * 0.6); a.tired = Math.min(1, a.tired + g * 0.5); score(g);
  }
  /** Men thrown at him count too. */
  F.bodies = (a) => {
    if (a.far > 60) return; for (const r of G.combat.launches) { if (r.done || r.t < 0.08 || !(r.body?.speed > 5) || bodies.has(r)) continue; const b = r.body.com; if (Math.abs(b.y - a.pos.y - 1.2) > 1.5 || Math.hypot(b.x - a.pos.x, b.z - a.pos.z) > 1.35 * a.scale) continue; bodies.add(r); const v = r.body.vel, l = Math.hypot(v.x, v.z) || 1; G.combat.hit(a, { kind: 'body', power: 0.5, dirX: v.x / l, dirZ: v.z / l, by: r.by }); r.body.push(-v.x * 0.7, 1.5, -v.z * 0.7); }
  };

  // ---------- antler to antler ----------
  function clash(a, k) {
    const run = P.charging ? 0.05 + 0.1 * P.chargePower : P.winding ? 0.02 : -0.07; const edge = clamp(F.edge * 0.45 + run - 0.08 * k, -0.34, 0.42); P.endCharge('clash'); P.winding = false; surge = 0;
    const x = (P.pos.x + a.pos.x) / 2, z = (P.pos.z + a.pos.z) / 2, y = P.pos.y + 1.6; K.chips(x, y, z, 26); K.dust(x, z, 16, 1, 2.8); K.steam(a, 9, 1.5); shot.k = 0; shot.roll = 0; a.set('lock'); phase('lock'); lock.start(a, { edge, ratio: ratio(a), habit: a.habit.lock, onEnd: (v) => { if (v > 0) win(true); else lose(); } });
    shot.jolt(2.2); G.shake(1.2, 0.5); G.hitstop(120); G.slowmo(0.16, 0.3, 0.6); G.viewmodel.impact?.(1); E.emit('fight:clash', { strength: 1, x, y, z }); E.emit('fight:lock', { rival: a }); if (G.rng.chance(0.6)) K.later(1.1, () => a.talk(RIVAL.lock, { force: true }), a);
  }

  // ---------- endings ----------
  function win() {
    const a = F.rival, inLock = !!P.locked, h = inLock ? P.yaw : heading(P, a), fx = fwdX(h), fz = fwdZ(h), x = a.pos.x, z = a.pos.z; phase('won'); F.edge = 1; surge = 0; lock.stop(); if (inLock) shot.leave(0.7);
    a.alive = false; a.kx = fx * 17 / a.heavy; a.kz = fz * 17 / a.heavy; a.set('thrown', 1.5); P.vel.set(fx * 3, 0, fz * 3); G.hitstop(130); G.slowmo(0.16, 0.6, 0.9); G.shake(1.3, 0.6); shot.jolt(2); P.recoil(0.2); G.viewmodel.impact?.(1); K.dust(x, z, 26, 1.3, 3.6); K.chips(x - fx * 1.4, a.pos.y + 1.6, z - fz * 1.4, 26); K.stars(a); E.emit('fight:shove', { by: P }); E.emit('fight:throw', { rival: a, x, y: a.pos.y + 1, z });
    owed = a; K.later(1.05, () => { pay(); a.talk(a.habit.says?.excuse || RIVAL.lose, { force: true, last: true, far: 200 }); a.stop('flee'); }, a);
  }
  /** The valley hears about it. */
  const pay = () => { if (!owed) return; const a = owed; owed = null; F.wins++; E.emit('fight:win', { rival: a }); };
  function lose() {
    const a = F.rival, lv = a.rival.level || 1, h = P.locked ? P.yaw : heading(P, a), fx = fwdX(h), fz = fwdZ(h); phase('lost'); surge = 0; lock.stop(); a.beaten++; a.bruise = clamp(Math.max(0, F.edge) * 0.35 + 0.07 * a.beaten, 0, 0.4); a.grudge = G.time + 40;
    P.locked = null; harm(a, 20 + 1.5 * lv); toss(h); P.vel.set(-fx * 9, 0, -fz * 9); P.vy = 4.4; P.grounded = false; G.hitstop(110); G.slowmo(0.3, 0.4, 0.6); G.shake(1.4, 0.7); K.dust(P.pos.x, P.pos.z, 22, 1.2, 3.2); E.emit('fight:shove', { by: a }); a.speed = 4; a.set('pose', 3.6);
    K.later(0.9, () => { E.emit('fight:lose', { rival: a }); a.talk(RIVAL.win.concat(a.rival.taunt || []), { force: true, far: 120 }); }, a);
  }
  /** You, briefly, as a projectile: sky, trees, ground. */
  function toss() {
    let t = 0; const side = G.rng.sign(), L = { type: 'thrown', input: true, look: true, immune: true, camera(cam) { const k = Math.sin(Math.PI * clamp(t / 1.15) ** 0.7); cam.rotateX(k * 0.85); cam.rotateZ(side * k * 0.45); if (t > 0.6) cam.position.y = Math.max(G.terrain.heightAt(P.pos.x, P.pos.z) + 0.8, cam.position.y - 0.9 * Math.sin(Math.PI * clamp((t - 0.6) / 0.6))); }, update(dt) { t += dt; if (t > 1.2 && P.locked === L) { P.locked = null; P.stun = 0.25; } } }; P.locked = L;
  }

  // ---------- interruptions ----------
  /** Whoever fires a gun near two bulls in the middle of something gets both of them. */
  E.on('bullet:fire', (b) => {
    const a = F.rival, h = b.by; if (!a || F.truced || h?.kind !== 'hunter' || !h.alive || !['stare', 'strut', 'charge', 'lock'].includes(F.phase) || a.open() || a.state === 'charge') return; const d = dist(a, h);
    if (d > 80 || d < 4 || h.pos.y - G.terrain.heightAt(h.pos.x, h.pos.z) > 1.4 || G.terrain.waterDepthAt(h.pos.x, h.pos.z) > 1 || !G.rng.chance(F.phase === 'lock' ? 0.8 : 0.6)) return;
    F.truced = true; K.later(0.4, () => { if (F.rival !== a || !h.alive || h.launchedAt || !['stare', 'strut', 'charge', 'lock'].includes(F.phase)) return; if (F.phase === 'lock') { F.edge = clamp(lock.W?.push ?? 0, -0.5, 0.5); lock.stop(); shot.leave(0.6); } phase('truce'); surge = 0; a.target = h; a.start('punish', 14); a.talk(BULL.interrupt, { force: true, far: 200 }); E.emit('fight:truce', { rival: a, hunter: h }); }, a);
  });
  /** Where were we. */
  F.resume = (hit) => { const a = F.rival; if (!a) return; phase('charge'); a.target = null; if (hit) K.later(1.5, () => a.talk(BULL.resume, { force: true, far: 200 }), a); a.resume(hit ? 3 : 1); };
  E.on('player:bellow', () => { if (F.phase === 'stare') F.accept('bellow'); });
  E.on('player:charge:start', () => { const a = F.rival; if ((F.phase === 'stare' || F.phase === 'strut') && dist(a, P) < 40 && bearing(P, a) < 0.5) F.accept('charge'); });
  E.on('hunter:down', ({ hit }) => { if (hit?.by === P && F.rival && F.phase !== 'lock' && G.rng.chance(0.6)) K.later(1.2, () => F.rival?.talk(BULL.approve), F.rival); });

  // ---------- every step ----------
  const taunts = (a) => (F.said === 0 ? (a.beaten ? BULL.again : RIVAL.notice) : F.said === 1 && !F.offered ? BULL.offer : a.rival.taunt || RIVAL.notice);
  /** Two bulls looking at each other: the picture creeps in on him, and tips down a little so that he stands on top of the poster. Runs after the player has placed the camera. */
  function creep(dt) {
    const a = F.rival, c = G.camera, looking = a && !P.locked && !P.winding && !P.charging && bearing(P, a) < 0.6, to = !looking ? 0 : F.phase === 'stare' ? 24 : F.phase === 'strut' ? 17 : a.state === 'paw' && dist(a, P) > 8 ? 11 : 0, low = looking && F.phase === 'stare' ? 0.15 : 0;
    zoom = damp(zoom, to, to > zoom ? 1.5 : 4.5, dt); tip = damp(tip, low, low ? 3 : 5, dt); if (P.locked) return; if (tip > 0.002) c.rotateX(-tip); if (zoom > 0.05) { c.fov -= zoom; c.updateProjectionMatrix(); }
  }
  F.update = (dt) => {
    creep(dt); const a = F.rival; if (!a) return; if (a.removed) return F.clear(); F.t += dt; surge = damp(surge, 0, 5, dt); if (!P.alive && F.phase !== 'won') { lock.stop(); if (P.locked) P.locked = null; over(); a.talk(BULL.lost, { force: true }); return a.stop('listen'); }
    if (F.phase === 'lock' && P.locked?.type !== 'lock') { lock.stop(); over(); return a.stop('listen'); }          // something else has hold of you
    const d = dist(a, P);
    if (F.phase === 'stare') {
      F.near = Math.min(F.near, d); if (F.t > [0.7, 4.6, 10][F.said]) { const first = F.said === 1 && !F.offered; a.talk(taunts(a), { force: F.said < 2 }); if (first) F.offered = true; F.said++; }
      if (d < 14 && F.t > 1.5 && (d < F.d0 - 1.5 || d < 7)) F.accept('close'); else if (d > F.near + 16 || d > 68) return leave(P.speed > 7); else if (F.t > 17) F.accept('bored');
    } else if (F.phase === 'strut') { if (F.t > 3.3) { phase('charge'); a.windUp(); } }
    else if (F.phase === 'charge') { F.far = d > 56 ? F.far + dt : 0; F.wet = P.swim > 0.5 && !a.habit.bog ? F.wet + dt : 0; if (F.far > 3.5 || F.wet > 7) return leave(true); }
    else if ((F.phase === 'won' || F.phase === 'lost') && F.t > 3.4) { const b = over(); if (b.fighting && b.state !== 'flee') b.stop(); return; }
    const W = lock.W; hud.push = F.phase === 'won' ? 1 : F.phase === 'lost' ? -1 : W ? W.push : damp(hud.push, F.edge, 8, dt); hud.balance = W ? W.balance : 0; hud.opening = W ? W.opening : F.phase === 'charge' && a.open() ? 0.6 : 0; hud.surge = W ? W.surge : surge; hud.braced = !!W?.braced;
  };
  F.clear = () => { pay(); if (P.locked && ['lock', 'thrown', 'after'].includes(P.locked.type)) P.locked = null; lock.stop(); shot.k = 0; F.rival = F.phase = null; F.cool = 0; G.hud.fight = null; surge = 0; };
  return F;
}
