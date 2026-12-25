// Keeping a family together without getting in your way: a loose formation, manners when you charge, and what everybody does about gunfire and wolves.
import { clamp, damp, dampAngle, fwdX, fwdZ, lerp, smooth, wrapPi, dist2, noise2, yawTo } from '../../core/math.js';
import { travel, stand, dist, heading } from './body.js';
import { CALVES, COWS } from './lines.js';

/** Places in the formation, as angles off your direction of travel (0 = ahead, pi = straight behind) and metres. The children run ahead, where you can see them. */
const CALF_AT = [[0.6, 6.8], [-0.68, 7.4], [1.35, 5.6], [-1.5, 5.8], [2.3, 5.4], [-2.3, 6], [2.9, 6.6]], COW_AT = [[-1.0, 10.5], [1.9, 9], [-2.4, 9.5], [2.7, 11.5], [-1.8, 11.5], [3.05, 13]];
const SCARY = (a) => a.kind === 'wolf' || a.kind === 'bear';

export function createHerd(G, K, F) {
  const P = G.player, E = G.events; const H = { cows: [], calves: [], yaw: P.yaw, vx: 0, vz: 0, px: 0, pz: 0, tuck: 0, file: 0, vroom: 0, still: 0, feed: 0, scare: 0, alarm: 0, cried: 0, saved: null, from: { x: 0, z: 0 }, beast: null }; const all = [], to = { x: 0, z: 0 }; let lookT = 0;
  const each = (fn) => { for (const a of H.cows) if (a.follow && !a.removed) fn(a); for (const a of H.calves) if (a.follow && !a.removed) fn(a); };

  H.update = (dt) => {
    all.length = 0; each((a) => all.push(a)); const mx = P.pos.x - H.px, mz = P.pos.z - H.pz; H.px = P.pos.x; H.pz = P.pos.z; if (!all.length) return; if (mx * mx + mz * mz < 4) { H.vx = damp(H.vx, mx / dt, 6, dt); H.vz = damp(H.vz, mz / dt, 6, dt); }       // how you really move, walls and slopes included
    if (P.speed > 1.2) H.yaw = dampAngle(H.yaw, Math.atan2(-P.vel.x, -P.vel.z), 1.1, dt); H.still = P.speed < 0.4 && !P.locked ? H.still + dt : 0; H.feed = P.eatingNow ? 4 : Math.max(0, H.feed - dt); H.scare = Math.max(0, H.scare - dt);
    // at a gallop they tuck in behind; when you sneak, everybody sneaks, in single file
    H.tuck = damp(H.tuck, smooth(6.5, 10, P.speed), 1.5, dt); H.file = P.sneaking && P.alive ? Math.min(2, H.file + dt) : Math.max(0, H.file - dt * 2); let c = 0, k = 0, n = 0; for (const a of all) if (a.kind === 'calf') { a.place = CALF_AT[k++ % CALF_AT.length]; a.rank = n++; } for (const a of all) if (a.kind !== 'calf') { a.place = COW_AT[c++ % COW_AT.length]; a.rank = n++; }
    // nobody stands inside anybody, you included: you are two metres of moose behind your own eyes
    const bx = fwdX(P.yaw), bz = fwdZ(P.yaw); for (const a of all) { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, b = clamp(dx * bx + dz * bz, -2, 0.2), ox = dx - bx * b, oz = dz - bz * b, d = Math.hypot(ox, oz) || 0.01, r = 0.8 + a.radius * 1.3; if (d < r && !P.locked) { const k = Math.min(2.4 * dt, r - d) / d; a.pos.x += ox * k; a.pos.z += oz * k; } }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const p = all[i], q = all[j], dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz) || 0.01, r = (p.radius + q.radius) * 1.45; if (d < r) { const s = Math.min((d < r * 0.6 ? 4 : 1.2) * dt, (r - d) / 2) / d; p.pos.x += dx * s; p.pos.z += dz * s; q.pos.x -= dx * s; q.pos.z -= dz * s; } }
    if ((lookT -= dt) <= 0) { lookT = 0.25; watch(0.25); }
  };

  /**
   * Teeth nearby? Tell everybody, once, and run to you. A calf that finds a wolf standing between you and it freezes instead:
   * that is a corner, and it lasts until you get there, bellow, or somebody's mother arrives. Twelve seconds of it is too many.
   */
  function watch(dt) {
    H.beast = null; let near = 46, any = null; for (const w of G.actors) if (SCARY(w) && w.alive && !w.launchedAt) { const d = dist(w, P); if (d < near) { near = d; H.beast = w; } }
    for (const a of H.calves) {
      let bad = null, bd = 26; if (a.follow) for (const w of G.actors) if (SCARY(w) && w.alive && !w.launchedAt && !w.intangible) { const d = dist(a, w); if (d < bd) { bd = d; bad = w; } } a.fear = bad; a.fearD = bd; if (!bad) { a.corner = 0; a.peril = Math.max(0, a.peril - dt / 4); continue; }
      any = a; const alone = dist(a, P), cut = bd < 9 && alone > 9 && a.state !== 'leave' && G.time > a.dared && Math.abs(wrapPi(heading(a, bad) - heading(a, P))) < 1, fresh = cut && a.corner <= 0 && G.time > a.cried && G.time > H.cried;
      if (H.alarm <= 0 || fresh) { E.emit('family:danger', { actor: a, from: bad, cornered: cut }); a.say(cut ? CALVES.cornered : CALVES.scared, { force: true, far: 150 }); a.bleat(); } H.alarm = 9;
      if (fresh) { a.cried = G.time + 14; H.cried = G.time + 7; H.saved = a; a.t = 0; G.toast(`${a.name} is cut off. Get there, or bellow`, { hold: 4, kind: 'danger' }); } a.corner = alone < 8 ? 0 : cut ? 1.6 : Math.max(0, a.corner - dt);
      a.peril = clamp(a.peril + (a.corner > 0 ? dt / 12 : -dt / (alone < 9 ? 5 : 12))); if (a.peril >= 1) { H.saved = null; if (G.run.year > 1) lost(a, bad); else a.peril = 0.6; }
      if (bd < 7) for (const m of H.cows) if (m.follow && m.kickT <= 0 && dist(m, a) < 16) { if (dist(m, bad) < 3.2) m.kick(bad, 0.5); else if (m.state === 'herd') m.guard = bad; }
    }
    if (!any && H.alarm > 0 && (H.alarm -= dt) <= 0) { const a = H.saved; H.saved = null; if (a && !a.removed && a.follow) { a.cheer(CALVES.safe); G.progression.addXP(30, `Came for ${a.name}`); E.emit('family:safe', { actor: a, calf: a.calf }); } }
    for (const m of H.cows) { if (m.guard && (m.guard.removed || !m.guard.alive || m.kickT > 0 || dist(m, m.guard) > 24)) m.guard = null; if (m.peril > 0) { m.peril = Math.max(0, m.peril - dt / 5); if (m.peril > 0.3 && H.beast && dist(m, H.beast) < 4) m.kick(H.beast, 0.5); } }
  }
  /** Dad has said something, loudly. Everybody small is suddenly very brave. */
  E.on('player:bellow', () => { for (const a of H.calves) if (a.follow && a.fear && dist(a, P) < 80) { a.dared = G.time + 6; a.corner = 0; } });
  /** Not eaten. Adopted. It still hurts. */
  function lost(a, by) { a.follow = a.family = false; a.alive = false; E.emit('family:lost', { calf: a.calf, actor: a, by }); G.toast(`${a.name} has moved in with an aunt across the valley`, { hold: 6, kind: 'lost' }); a.leave(by.pos); }

  /** Bang. Away from the gun, then back to you. */
  E.on('bullet:fire', (b) => { const h = b.by; if (!h?.pos || h === P) return; for (const a of all) if (!a.removed && a.follow && (dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z) < 60) && !(G.time < a.brave)) { a.brave = G.time + 9; H.scare = 5; H.from.x = h.pos.x; H.from.z = h.pos.z; if (a.state === 'herd') { const y = yawTo(h.pos.x, h.pos.z, a.pos.x, a.pos.z) + G.rng.range(-0.5, 0.5); a.gx = a.pos.x + fwdX(y) * 26; a.gz = a.pos.z + fwdZ(y) * 26; a.bolt = G.rng.range(1.6, 2.6); } } });

  /** Family is not a target. A horn in the ribs only counts if she stood plainly in front of you when you set off; a kick only if there was nobody else about it could have been meant for. */
  const blame = (fair) => { const fx = fwdX(P.yaw), fz = fwdZ(P.yaw); for (const a of H.cows) { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z; a.fair = fair(dx * fx + dz * fz, Math.abs(dx * -fz + dz * fx)); } };
  E.on('player:charge:start', () => blame((s, w) => s > 1.2 && s < 12 && w < 1.1));
  for (const e of ['player:swipe', 'player:kick']) E.on(e, () => { const meant = G.actors.some((h) => (h.kind === 'hunter' || h.kind === 'goose' || SCARY(h)) && h.alive && dist(h, P) < 10); blame(() => !meant); });

  /** Anyone in front of you when you lower your head had better not be. Returns true while stepping out of the way. */
  function clearLane(a, dt) {
    const wind = P.winding && P.windup > 0.04, run = P.charging; if (!wind && !run) { a.aside = false; return false; } const y = run ? P.chargeYaw : P.yaw, fx = fwdX(y), fz = fwdZ(y), dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, s = dx * fx + dz * fz, w = dx * -fz + dz * fx;
    if (s < 0.3 || s > 28 || Math.abs(w) > 3.6) return false; const side = w >= 0 ? 1 : -1, hop = Math.abs(w) < 2 ? 5.5 : 2.5; if (!a.aside) { a.aside = true; a.kx = -fz * side * hop; a.kz = fx * side * hop; K.dust(a.pos.x, a.pos.z, 3, 0.4); }
    a.look = P.pos; a.alert = 0.9; travel(G, a, dt, a.pos.x - fz * side * 6 + fx, a.pos.z + fx * side * 6 + fz, 7, { arrive: false, accel: 14, turn: 6 }); return true;
  }
  /** Nobody walks through you either: if you stand on the way to `to`, aim past your shoulder. */
  function past(a, room) {
    const dx = to.x - a.pos.x, dz = to.z - a.pos.z, l = Math.hypot(dx, dz); if (l < 0.5) return; const ux = dx / l, uz = dz / l, px = P.pos.x - a.pos.x, pz = P.pos.z - a.pos.z, s = px * ux + pz * uz, w = pz * ux - px * uz; if (s < 0 || s > l || Math.abs(w) > room) return;
    const k = (w > 0 ? -1.25 : 1.25) * room; to.x = P.pos.x - uz * k; to.z = P.pos.z + ux * k;
  }
  /** Far behind and nobody looking: be there already. */
  function catchUp(a, d) {
    if (d < 88 || P.locked) return false; const seen = Math.abs(wrapPi(heading(P, a) - P.yaw)) < 1 && d < 170 && G.sight({ x: a.pos.x, y: a.pos.y + 1.4, z: a.pos.z }, P.eye) > 0.05; if (seen) return false;
    for (let i = 0; i < 8; i++) { const y = P.yaw + Math.PI + G.rng.range(-0.8, 0.8), r = G.rng.range(36, 52), x = P.pos.x + fwdX(y) * r, z = P.pos.z + fwdZ(y) * r; if (Math.hypot(x, z) > 445 || G.terrain.waterDepthAt(x, z) > 0.8 || G.colliders.query(x, z, 1).length) continue; a.pos.set(x, G.terrain.heightAt(x, z), z); a.yaw = yawTo(x, z, P.pos.x, P.pos.z); a.speed = 5; return true; } return false;
  }

  /** One step in the life of a follower. */
  H.steer = (a, dt) => {
    if (a.state !== 'herd') a.set('herd'); const calf = a.kind === 'calf', d = dist(a, P), [ang, r] = a.place || [2.6, 9], top = calf ? 10.6 : 11.4; a.nod = 0; a.tilt = 0; a.alert = H.scare > 0 || a.fear ? 1 : 0.15;
    if (a.bolt > 0) { a.bolt -= dt; a.look = null; travel(G, a, dt, a.gx, a.gz, top, { accel: 11, turn: 4, arrive: false, wade: 1 }); return; }
    if (clearLane(a, dt)) return; if (d > 88) catchUp(a, d);
    if (a.guard) { travel(G, a, dt, a.guard.pos.x, a.guard.pos.z, 9.5, { accel: 9, turn: 4, arrive: false }); if (dist(a, a.guard) < 3) a.kick(a.guard, 0.5); return; }

    // where to be
    let x, z, want = 0; const wade = P.swim > 0.4 || G.terrain.waterDepthAt(P.pos.x, P.pos.z) > 0.7 ? 99 : 0.75; const duel = F.rival && F.phase !== 'stare' ? F.rival : null, court = G.court?.cow, beast = calf ? a.fear : null;
    if (beast) { const y = heading(beast, P); x = P.pos.x + fwdX(y) * 2.8; z = P.pos.z + fwdZ(y) * 2.8; want = top; if (a.corner > 0) return a.cower(beast, dt); }                         // to you, unless there is a wolf in the way
    else if (H.scare > 0) { const y = yawTo(H.from.x, H.from.z, P.pos.x, P.pos.z) + clamp(wrapPi(ang), -0.5, 0.5) * 0.8; x = P.pos.x + fwdX(y) * (r * 0.75); z = P.pos.z + fwdZ(y) * (r * 0.75); want = 7; }                                                        // behind you, as seen from the gun
    else if (duel || court) { const y = duel ? yawTo(duel.pos.x, duel.pos.z, P.pos.x, P.pos.z) : P.yaw + Math.PI, q = r + (duel ? 9 : 7); x = P.pos.x + fwdX(y + wrapPi(ang) * 0.35) * q; z = P.pos.z + fwdZ(y + wrapPi(ang) * 0.35) * q; }                         // front-row seats, not too close
    else if (H.file > 0.6) { const q = 3.6 + a.rank * 2.5; x = P.pos.x - fwdX(H.yaw) * q; z = P.pos.z - fwdZ(H.yaw) * q; a.nod = -0.42; a.alert = 0.8; }                                              // nobody saw us
    else { const n = noise2(G.time * 0.045, a.no * 7.7), y = H.yaw + lerp(ang, Math.sign(ang) * Math.max(2.25, Math.abs(ang)), H.tuck) + n * 0.4, q = (r + (a.cold || 0)) * (1 + n * 0.25) * (H.still > 6 ? 0.8 : 1); x = P.pos.x + fwdX(y) * q; z = P.pos.z + fwdZ(y) * q; }
    const walk = P.speed > 0.8 && !want && !duel && !court, off = dist2(a.pos.x, a.pos.z, x, z), slack = walk ? 0 : a.moving ? 1.1 : beast ? 1 : calf ? 2.4 : 3.6; a.moving = off > slack;
    if (walk) {                                                              // keep pace with you and drift toward the place from there, but not through you
      let vx = H.vx + (x - a.pos.x) * 0.65, vz = H.vz + (z - a.pos.z) * 0.65; const room = calf ? 2.8 : 3.8; if (d < room) { const k = ((room - d) * 3) / (d || 1); vx += (a.pos.x - P.pos.x) * k; vz += (a.pos.z - P.pos.z) * k; }
      const v = Math.hypot(vx, vz) || 1; a.look = null; travel(G, a, dt, a.pos.x + (vx / v) * 9, a.pos.z + (vz / v) * 9, clamp(v, 0.6, top), { wade, turn: 3.2, accel: 6, arrive: false }); return;
    }
    if (a.moving) { a.look = null; to.x = x; to.z = z; past(a, calf ? 2.4 : 3.4); travel(G, a, dt, to.x, to.z, clamp(Math.max(want, off * 0.75), 1.35, top), { wade, turn: 3, accel: want ? 10 : 5 }); return; }
    // there. Do as you do
    a.look = duel ? duel.pos : court ? court.pos : beast ? beast.pos : null; if (duel || court || beast || H.scare > 0) { a.act = 'idle'; return stand(G, a, dt, a.look ? yawTo(a.pos.x, a.pos.z, a.look.x, a.look.z) : undefined, 1.6); }
    a.busyT = (a.busyT ?? 0) - dt; if (a.busyT <= 0) { a.busyT = G.rng.range(4, 9); a.pastime = H.still > 13 && G.rng.chance(0.7) ? 'lie' : H.feed > 0 || H.still > 2 ? (G.rng.chance(0.78) ? 'graze' : 'idle') : 'idle'; if (a.pastime === 'idle' && G.rng.chance(0.6)) a.glance = { x: P.pos.x, z: P.pos.z }; else a.glance = null; }
    if (H.still < 1 && a.pastime === 'lie') a.pastime = 'idle'; a.act = a.swimming ? 'idle' : a.pastime; if (a.act !== 'graze') a.look = a.glance; stand(G, a, dt);
  };
  /** Somebody won, somebody lost. The family has views. */
  E.on('fight:win', () => { K.later(2.6, () => { const m = H.cows.find((a) => a.follow); m?.say(COWS.cheer, { force: true }); H.calves.find((a) => a.follow)?.cheer(); }); });
  E.on('fight:lose', ({ fled }) => { if (!fled) K.later(3.2, () => H.cows.find((a) => a.follow)?.say(COWS.console, { force: true })); });
  E.on('launch:start', (r) => { if (r.by === P && G.rng.chance(0.3)) K.later(1.4, () => H.calves.find((a) => a.follow && dist(a, P) < 25)?.cheer()); });
  H.clear = () => { H.scare = H.still = H.feed = H.alarm = H.cried = H.file = H.tuck = H.vroom = 0; H.beast = H.saved = null; };
  return H;
}
