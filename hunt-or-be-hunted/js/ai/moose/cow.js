// A cow. She does not run from you and she has never turned anybody down. Whatever you do near her, it ends nose to nose, and then there is music (game/court.js).
// Come too fast and she kicks: this is how you get to fly (game/flown.js). Once she is with you she has a hobby: she brings back whoever you launch (game/rally.js).
// Where she walks in between is up to herd.js; this file keeps her opinions and her hind legs.
import { clamp, fwdX, fwdZ, wrapPi, dist2, yawTo } from '../../core/math.js';
import { GENES, MUTATIONS } from '../../content/genes.js';
import { COW, inOwnWords } from '../../content/moose.js';
import { makeBody, travel, stand, show, pace, elbow, dist, heading } from './body.js';
import { COWS, RALLY } from './lines.js';

const FAR = 46, NEAR = 5.3, STAND = 9.5;                                      // metres: she notices you, you have met, and how far away she plays
/** What this player has already been through with cows. flown: kicked across the meadow, met: noses. */
export const manners = (G) => (G.save.data.seen.cows ??= { flown: 0, met: 0, won: 0, fetched: 0 });

export function makeCow(G, K, { F, court, herd, rally, flown }, def, x, z) {
  const P = G.player, E = G.events, R = () => G.rng, gene = GENES.concat(MUTATIONS).find((g) => g.id === def.gene); def.wants ??= G.rng.int(6, 40);
  const a = makeBody(G, 'cow', def, x, z, { scale: gene?.scale || 1, radius: 0.8, agility: 2.6, draft: 1.3, coat: gene?.coat || null });
  Object.assign(a, { cow: def, peril: 0, goal: { x, z }, home: { x, z }, soft: 0, cross: 0, kickT: 0, target: null, fair: false, callT: R().range(8, 40), chat: R().range(20, 60), shy: 0, waited: 0, full: 0, gift: null, kept: null, tries: 0, how: null, scent: { kind: 'cow', lines: [...(def.scent || ['Pondweed.', 'Good judgement, until now.']), COWS.standards[def.wants > 30 ? 2 : def.wants > 15 ? 1 : 0]] } });
  a.say = (lines, o) => K.speak(a, inOwnWords(def, lines), o);
  const calm = () => ['graze', 'listen', 'wander', 'call', 'rest', 'come', 'notice'].includes(a.state);
  a.calm = calm;

  const next = () => { a.look = null; a.nod = a.tilt = 0; a.alert = 0.1; a.gift = null; if (a.follow) return a.set('herd'); const id = R().weighted([{ id: 'graze', w: 6 }, { id: 'wander', w: 3 }, { id: 'listen', w: 2 }, { id: 'rest', w: G.env.night > 0.5 ? 5 : 0.6 }]).id; if (id === 'wander') { const q = G.director.clearSpot(a.home.x, a.home.z, 10, 26); a.goal.x = q.x; a.goal.z = q.z; } a.set(id, { graze: R().range(7, 16), listen: R().range(2, 4), rest: R().range(10, 20) }[id] || 25); };
  a.next = next;
  a.voice = () => { E.emit('cow:call', { x: a.pos.x, z: a.pos.z, real: true, actor: a }); a.known = Math.max(a.known, G.time + 20); };
  /** Somebody else wants something from you at the moment. */
  const trouble = () => { for (const h of G.actors) if (h.alive && !h.launchedAt && ((h.kind === 'hunter' && ((h.aiming > 0.05 && dist(h, P) < 60) || (dist(h, P) < 13 && !h.retired))) || ((h.kind === 'wolf' || h.kind === 'bear') && dist(h, P) < 34))) return h; return null; };

  // ---------- the two of you ----------
  const free = () => P.alive && !P.locked && !F.phase && !court.cow && !rally.rec && !a.follow && calm() && G.time > a.shy && P.swim < 0.5;
  /** Are you going too fast, and does it end at her? People who ride past are left alone. */
  const rammed = () => { const s = P.speed; if (!P.charging && s < 6.6) return false; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, on = (dx * P.vel.x + dz * P.vel.z) / (s || 1); return on > 0 && on < 3.2 + s * 0.34 && Math.abs(dx * P.vel.z - dz * P.vel.x) / (s || 1) < 2.5; };
  /** The hooves, or, for somebody who has met them, the brakes. */
  const greet = () => (P.charging || !manners(G).flown ? boot() : (keep(), flown.skid(a, () => after('skid'))));
  /** She was in the middle of something. */
  const keep = () => { a.kept = a.gift && a.target ? { h: a.target, gift: a.gift } : null; };
  /** You are nose to nose. Either she goes on with what she was doing, or this is about you. */
  function after(how, feet = false) {
    const k = a.kept; a.kept = null; if (k && a.serve(k.h, { ...k.gift, line: k.gift.said ? COWS.resume : k.gift.line })) return; if (!feet) return hello(how); a.how = 'again'; a.set('come', 14);
  }
  /** Where are you going? */
  function meet(dt) {
    if (!free()) return; const d = dist(a, P); if (d > FAR) { a.waited = 0; return; } const at = P.speed > 0.6 ? ((a.pos.x - P.pos.x) * P.vel.x + (a.pos.z - P.pos.z) * P.vel.z) / (d * P.speed || 1) : 0, bad = trouble();
    if (rammed()) return bad && !P.charging ? undefined : greet();
    if (d < NEAR && !bad) return hello(a.how || 'met'); if (bad) { if (d < 9 && a.say(COWS.behind)) a.shy = G.time + 3; return; }
    const seen = Math.abs(wrapPi(heading(P, a) - P.yaw)) < 0.5, still = P.speed < 0.6; a.waited = still && (seen || d < 14) ? a.waited + dt : Math.max(0, a.waited - dt * 2); if (a.waited > 0.9 && a.state !== 'come') { a.how ??= 'came'; a.set('come', 16); }
    else if (a.state !== 'notice' && a.state !== 'come' && (at > 0.6 || seen) && d < 34) { a.known = Math.max(a.known, G.time + 12); a.set('notice', 4); }
  }
  /** Noses. */
  function hello(how) { a.how = null; a.waited = 0; manners(G).met++; if (!court.start(a, { how })) a.shy = G.time + 2; }
  /** She heard hooves. She turns round, because that is the end she does this with. */
  function boot(o = null) { keep(); a.speed = 0; a.fast = P.charging; a.how2 = o; a.set('boot', 5); }
  a.boot = boot;

  const wild = {
    graze(dt) { a.act = 'graze'; stand(G, a, dt); if (a.t > a.dur) next(); },
    listen(dt) { a.act = 'idle'; a.alert = 0.7; a.look ??= { x: a.pos.x + R().range(-20, 20), z: a.pos.z + R().range(-20, 20) }; stand(G, a, dt); if (a.t > a.dur) next(); },
    rest(dt) { a.act = 'lie'; stand(G, a, dt); if (a.t > a.dur) next(); },
    wander(dt) { if (travel(G, a, dt, a.goal.x, a.goal.z, 1.4) < 1.6 || a.t > a.dur) next(); },
    call(dt) { a.act = 'call'; a.look = P.pos; stand(G, a, dt); if (!a.beat && a.t > 0.3) { a.beat = 1; a.voice(); } if (a.t > 2.8) next(); },
    /** Looks up, chewing. */
    notice(dt) { a.act = 'idle'; a.alert = 0.5; a.look = P.eye; a.nod = 0.05 * Math.sin(a.t * 7); stand(G, a, dt, dist(a, P) < 22 ? heading(a, P) : undefined, 1.1); if (a.t > a.dur) next(); },
    /** On her way to you, not hurrying. After a bellow she hurries. */
    come(dt) { a.alert = 0.7; a.look = P.eye; const d = dist(a, P); if (d > 170 || a.t > a.dur) { a.how = null; return next(); } if (d < 4.4) return stand(G, a, dt, heading(a, P), 3); travel(G, a, dt, P.pos.x, P.pos.z, a.how === 'called' ? (d > 14 ? 10.5 : 5.5) : d > 14 ? 4.5 : 2.6, { near: 3.4, turn: 3.2, accel: 7 }); },
  };

  // ---------- hind legs ----------
  /** Can he be kicked now, will he be on his feet again soon, or never? */
  const up = (h) => h.alive && !h.launchedAt && !h.intangible, soon = (h) => !!h.launchedAt && !h.alive && (h.flights || 0) < 2 && !h.snagged;
  /** Whoever she is about to kick belongs to you, and you would like him back. line: said before she does it. need: how often she wants to see him again before she is impressed. */
  a.serve = (h, { line = null, need = 0, walk = false } = {}) => { if (!h || h.removed || a.state === 'dance' || !(up(h) || soon(h))) return false; a.target = h; a.gift = { line, need, walk }; a.tries = 0; a.seen2 = false; a.set('fetch', 15); return true; };
  /** Somebody in the air is on his way to her. */
  a.expect = () => { if (a.removed || a.state === 'dance') return false; if (a.state !== 'await' && a.state !== 'kick' && a.state !== 'volley') a.set('await', 12); return true; };
  function kick(h, power) { a.target = h; a.force = power; a.stern = yawTo(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.speed = 0; a.set('kick', 1); }
  a.kick = (h, power = 0.45) => { if (a.kickT <= 0 && !['kick', 'dance', 'await', 'volley', 'fetch', 'offer'].includes(a.state)) { a.gift = null; kick(h, power); } };
  const whirl = (dt, by = 0.2) => { a.yaw = wrapPi(a.yaw + wrapPi(a.stern - a.yaw) * Math.min(1, dt / Math.max(dt, by - a.t))); };

  /** Even while she is busy with somebody, a stranger does not get run over. */
  const interrupted = () => { if (a.follow || !P.alive || (P.locked && P.locked.type !== 'lens') || F.phase || court.cow || rally.rec || P.swim > 0.5 || !rammed()) return false; if (P.locked) P.locked = null; greet(); return true; };

  /** Moods that beat everything else, hers or the herd's. */
  const moods = {
    /** You hit her. She would like a moment. */
    scold(dt) { a.act = 'idle'; a.alert = 1; a.look = P.eye; stand(G, a, dt, heading(a, P), 2.4); if (a.t > a.dur) next(); },
    /** Full gallop, meet full stop. */
    boot(dt) {
      a.act = 'kick'; a.look = null; a.stern = heading(P, a); stand(G, a, dt); whirl(dt); if (a.beat || a.t < 0.24) { if (a.t > 0.9) { a.act = 'idle'; a.look = P.eye; } if (a.t > a.dur || (a.t > 1.2 && P.locked?.type !== 'flown')) { const wide = a.wide; a.wide = false; if (wide && P.alive && !P.locked && dist(a, P) < 14) after('skid'); else next(); } return; } a.beat = 1; if (!P.alive || P.locked || dist(a, P) > 5.5) { a.wide = true; return; } K.dust(P.pos.x, P.pos.z, 14); manners(G).flown++;
      const nth = manners(G).flown; flown.fly(a, { far: a.fast ? 21 : 14, feet: nth > 2, lines: nth > 2 ? COWS.again : nth === 1 ? COWS.arrived.slice(0, 1) : COWS.arrived, first: nth === 1, then: (feet) => after('flown', feet), ...(a.how2 || {}) }); a.how2 = null;
    },
    /** Standing over you, looking down. Where, is up to game/flown.js. */
    over() { a.speed = 0; if (P.locked?.type !== 'flown') next(); },
    /** We were dancing. */
    furious(dt) {
      const h = a.target; if (!h || h.removed || !h.alive || h.launchedAt || a.t > 12) { a.target = null; return next(); } const d = dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.alert = 1; a.look = h.pos;
      if (d > 2.4) travel(G, a, dt, h.pos.x, h.pos.z, 10.5, { accel: 9, turn: 3.6, arrive: false, near: 0.2, wade: 1.1 }); else kick(h, 0.62);
    },
    /** Round him, until he is between the two of you. */
    fetch(dt) {
      if (interrupted()) return; const h = a.target, g = a.gift || {}; if (!h || h.removed || a.t > a.dur || !(up(h) || soon(h)) || !P.alive) { a.target = null; E.emit('cow:gaveup', { cow: a }); return next(); } const ux0 = h.pos.x - P.pos.x, uz0 = h.pos.z - P.pos.z, l = Math.hypot(ux0, uz0) || 1, ux = ux0 / l, uz = uz0 / l, wx = -uz, wz = ux;
      const rx = a.pos.x - h.pos.x, rz = a.pos.z - h.pos.z, r = Math.hypot(rx, rz), off = Math.atan2(rx * wx + rz * wz, rx * ux + rz * uz), side = Math.sign(off) || 1; a.alert = 0.8; a.look = h.pos; const ready = up(h);
      // somebody who runs along with her never lets her get round to the far side: after a while any side will do
      if (Math.abs(off) < 0.75 + Math.max(0, a.t - 3.5) * 0.4 && r < (ready ? 2.7 : 4)) { if (!ready) { a.act = 'idle'; a.nod = -0.35; return stand(G, a, dt, heading(a, h), 3); } a.nod = 0; if (g.line && !g.said) return a.set('offer', 1.75); return kick(h, 0.6); }
      const at = Math.abs(off) > 0.6 ? off - side * 0.85 : 0, R0 = at ? 3.4 : ready ? 2 : 3, c = Math.cos(at) * R0, s = Math.sin(at) * R0; a.nod = 0; travel(G, a, dt, h.pos.x + ux * c + wx * s, h.pos.z + uz * c + wz * s, g.walk ? (r > 9 ? 6.2 : 3.4) : r > 10 && a.follow ? 15 : r > 7 ? 12 : 7, { arrive: false, near: 0.25, turn: 5, accel: 16, wade: 99, swim: 6 });
    },
    /** Looks at him. Looks at you. */
    offer(dt) { if (interrupted()) return; const h = a.target; if (!h || !up(h)) return a.set('fetch', 9); if (!a.seen2) { a.seen2 = true; E.emit('cow:offer', { cow: a, target: h }); } a.act = 'idle'; h.yaw = wrapPi(h.yaw + wrapPi(heading(h, a) - h.yaw) * (1 - Math.exp(-5 * dt))); a.look = a.t < 0.5 ? h.pos : P.eye; a.nod = a.t < 0.5 ? -0.3 : 0; stand(G, a, dt, heading(a, P), 3); if (!a.beat && a.t > 0.45) { a.beat = 1; a.gift.said = true; a.say(a.gift.line, { force: true, far: 200 }); } if (a.t > a.dur) { if (dist(a, h) > 3.2) a.set('fetch', 9); else kick(h, 0.6); } },
    /** Hind legs. Turns her back first, which is the only warning. */
    kick(dt) {
      a.act = 'kick'; a.look = null; stand(G, a, dt); whirl(dt); if (a.gift && !a.beat && a.target) a.target.yaw = wrapPi(a.target.yaw + wrapPi(heading(a.target, a) - a.target.yaw) * (1 - Math.exp(-14 * dt))); if (a.t > 0.85) { a.kickT = a.gift ? 1 : 5; a.target = null; if (rally.cow === a) return a.set('await', 12); a.gift = null; return next(); } if (a.beat || a.t < 0.24) return;
      a.beat = 1; const h = a.target, dx = h.pos.x - a.pos.x, dz = h.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1; if (d > 4 || !h.alive) return; const g = a.gift, rec = G.combat.hit(h, { kind: 'kick', power: a.force, dirX: dx / d, dirZ: dz / d, by: a }); K.dust(h.pos.x, h.pos.z, 10); if (a.far < 40) { G.hitstop(50); G.shake(0.35, 0.25); }
      if (h.kind !== 'hunter') { if (R().chance(0.45)) a.say(COWS.defend, { force: true }); return; } a.cross = 0; a.soft = Math.max(a.soft, 0.15); E.emit('cow:kick', { cow: a, target: h, gift: !!g });
      if (g) { if (rec?.body && rally.serve(rec, a, { need: g.need })) return; if (!rec?.body && a.follow) { a.gift = null; K.later(0.5, () => a.say(RALLY.stuck, { force: true, far: 200 }), a); } else if (!rec?.body && a.tries++ < 2) { if (a.tries === 1) a.say(RALLY.stuck, { force: true }); K.later(0.62, () => { if (!a.follow || a.state === 'kick' || a.state === 'herd') { a.target = h; a.gift = { ...g, said: true }; a.set('fetch', 8); } }, a); } } else K.later(1, () => a.say(COWS.kicked, { force: true }), a);
    },
    /** Her back to you, looking up. */
    await(dt) {
      if (!rally.rec || rally.cow !== a) { if (a.t > 0.5) next(); a.act = 'idle'; return stand(G, a, dt); } const due = rally.due(a), y = heading(P, a), d = dist(a, P), move = (due === null || due > 0.75) && Math.abs(d - STAND) > 1.8; a.alert = 0.9; a.nod = 0; a.look = rally.rec.body.com; a.stern = y;
      if (move) travel(G, a, dt, P.pos.x + fwdX(y) * STAND, P.pos.z + fwdZ(y) * STAND, clamp(Math.abs(d - STAND) * 1.8, 4, 12.5), { near: 0.6, turn: 5, accel: 14, wade: 99, swim: 6 }); else { a.act = 'idle'; stand(G, a, dt, y, 5.5); } if (due !== null && due < 0.25) a.set('volley', 0.85);
    },
    volley(dt) {
      a.act = 'kick'; a.look = null; a.stern = heading(P, a); stand(G, a, dt); whirl(dt); const due = rally.due(a); if (!a.beat && (due === null || due < 0.012)) { a.beat = 1; if (due !== null && rally.receive(a)) { const c = rally.rec.body.com; K.dust(c.x, c.z, 6); G.shake(0.2, 0.2); if (rally.n < 2 || R().chance(0.6)) K.later(0.25, () => rally.cow === a && a.say(rally.n > 6 ? RALLY.still : RALLY.insist, { force: true, far: 200 }), a); } }
      if (a.t > a.dur) a.set('await', 12);
    },
  };
  /** Annoyed at one man in particular, or, failing that, at the next one. */
  a.rage = (h) => { a.cross = G.time + 90; const near = h && h.alive && dist(a, h) < 70 && h.pos.y - G.terrain.heightAt(h.pos.x, h.pos.z) < 1.4; if (near) { a.target = h; a.gift = a.follow ? null : { need: 1, said: true }; a.set('furious', 12); } else next(); };
  function grudges() { if (G.time > a.cross || moods[a.state] || a.state === 'dance') return; for (const h of G.actors) if (h.kind === 'hunter' && h.alive && !h.launchedAt && dist(a, h) < 22 && h.pos.y - a.pos.y < 2) { a.target = h; a.set('furious', 12); return; } }

  /** Bellow within earshot. Hers is the family's business (game/rally.js); a stranger simply comes and asks what you want. */
  a.hear = (d) => { if (a.family || a.follow || d > 280 || !calm()) return; K.later(R().range(0.4, 0.9), () => { if (a.follow || !calm()) return; if (d < 150) { a.how = 'called'; a.voice(); a.set('come', 30); } else a.set('call', 3); }, a); };
  a.onHit = (h) => {
    if (h.by !== P) return { launch: false }; if (moods[a.state] || a.state === 'dance') return { absorb: true }; K.dust(a.pos.x, a.pos.z, 8); def.love = Math.max(0.1, (def.love ?? 0.5) - 0.12); E.emit('cow:hurt', { cow: a, family: !!a.family }); a.say(COWS.hurt, { force: true }); a.set('scold', 2.2); a.shy = G.time + 2.5; return { absorb: true };
  };
  a.update = (dt0) => {
    a.busy = a.follow || a.state === 'dance' || !!moods[a.state]; a.intangible = !!a.family && !a.fair; const dt = pace(G, a, dt0); if (!dt) return; a.t += dt; a.kickT = Math.max(0, a.kickT - dt); grudges();
    if (a.state !== 'dance') {
      if (moods[a.state]) moods[a.state](dt); else if (a.follow) { herd.steer(a, dt); if ((a.chat -= dt) < 0) { a.chat = R().range(45, 100); if (!P.locked && !herd.scare && !herd.alarm && !rally.rec) a.say(COW.family, { far: 25 }); } }
      else { (wild[a.state] || next)(dt); meet(dt); if (G.env.season === 0 && (a.callT -= dt) < 0) { a.callT = R().range(38, 70); if (calm() && a.state !== 'notice' && a.state !== 'come') a.set('call', 3); } }
      K.hooves(a, dt, 0.4); elbow(G, a, 0.6);
    }
    show(G, a, dt);
  };
  next(); a.t = R().range(0, a.dur * 0.8); return a;
}
