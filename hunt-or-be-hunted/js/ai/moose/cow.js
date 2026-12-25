// A cow with standards. Walk up slowly, smelling of something, and she might let you introduce yourself (game/court.js takes it from there).
// Once she has moved in, herd.js decides where she walks; this file keeps her opinions.
import { clamp, fwdX, fwdZ, wrapPi, dist2, yawTo } from '../../core/math.js';
import { WALLOWS } from '../../world/layout.js';
import { GENES, MUTATIONS } from '../../content/genes.js';
import { COW, cowType, inOwnWords } from '../../content/moose.js';
import { makeBody, travel, stand, show, pace, elbow, dist, heading, bearing } from './body.js';
import { COWS } from './lines.js';

const DIRS = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east'];

/** How strong you have to smell. The first one is easily impressed; after that they talk to each other. */
export function taste(G) { const n = G.run?.cows?.length || 0, y = G.run?.year || 1; return Math.round(n ? clamp(12 + n * 5 + y * 2 + G.rng.range(-3, 8), 10, 45) : G.rng.range(8, 13)); }

export function makeCow(G, K, { F, court, herd }, def, x, z) {
  const P = G.player, R = () => G.rng, gene = GENES.concat(MUTATIONS).find((g) => g.id === def.gene); def.wants ??= clamp(taste(G) + cowType(def.name).wants, 6, 48);
  const a = makeBody(G, 'cow', def, x, z, { scale: gene?.scale || 1, radius: 0.8, agility: 2.6, draft: 1.3, coat: gene?.coat || null });
  Object.assign(a, { cow: def, peril: 0, goal: { x, z }, home: { x, z }, sulk: 0, rude: 0, soft: 0, impressed: 0, cross: 0, kickT: 0, target: null, fair: false, callT: R().range(8, 40), chat: R().range(20, 60), judgeT: R().next() * 0.2, scent: { kind: 'cow', lines: [...(def.scent || ['Pondweed.', 'Good judgement, until now.']), COWS.standards[def.wants > 30 ? 2 : def.wants > 15 ? 1 : 0]] } });
  a.say = (lines, o) => K.speak(a, inOwnWords(def, lines), o);
  const likes = () => P.musk >= def.wants || G.time < a.impressed;
  const calm = () => ['graze', 'listen', 'wander', 'curious', 'call', 'rest', 'come'].includes(a.state);

  const next = () => { a.look = null; a.nod = a.tilt = 0; a.alert = 0.1; const id = R().weighted([{ id: 'graze', w: 6 }, { id: 'wander', w: 3 }, { id: 'listen', w: 2 }, { id: 'rest', w: G.env.night > 0.5 ? 5 : 0.6 }]).id; if (id === 'wander') { const q = G.director.clearSpot(a.home.x, a.home.z, 10, 26); a.goal.x = q.x; a.goal.z = q.z; } a.set(id, { graze: R().range(7, 16), listen: R().range(2, 4), rest: R().range(10, 20) }[id] || 25); };
  /** Run from a point, looking back once. */
  a.spook = (from, secs = 3.4, lines = COW.spooked) => { if (a.state === 'dance' || a.state === 'furious') return; const h = yawTo(from.x, from.z, a.pos.x, a.pos.z) + R().range(-0.6, 0.6); a.goal.x = a.pos.x + fwdX(h) * 60; a.goal.z = a.pos.z + fwdZ(h) * 60; a.set('spooked', secs * R().range(0.85, 1.2)); if (lines) a.say(lines); };
  /** Not interested, with a reason. */
  function snub(lines, fill) { const h = heading(P, a) + R().range(-0.5, 0.5); a.goal.x = a.pos.x + fwdX(h) * 9; a.goal.z = a.pos.z + fwdZ(h) * 9; a.rude = G.time + 10; a.set('snub', 5); a.say(lines, { force: true, fill }); }
  function soap() { let w = WALLOWS[0], bd = 1e9; for (const q of WALLOWS) { const d = dist2(q.x, q.z, P.pos.x, P.pos.z); if (d < bd) { bd = d; w = q; } } const dir = DIRS[Math.round((yawTo(P.pos.x, P.pos.z, w.x, w.z) / (Math.PI / 4) + 8)) % 8]; snub(P.musk > def.wants * 0.7 ? COWS.nearly : R().chance(0.75) ? COWS.soap : COW.snub, { dir }); G.events.emit('cow:snub', { cow: a, reason: 'soap', wallow: w, musk: P.musk, wants: def.wants }); }
  a.voice = () => { G.events.emit('cow:call', { x: a.pos.x, z: a.pos.z, real: true, actor: a }); a.known = Math.max(a.known, G.time + 20); };

  /** What does she make of the way you are coming? A few times a second. */
  function judge(dt) {
    if ((a.judgeT -= dt) > 0) return; a.judgeT = 0.2; const d = dist(a, P); if (d > 42 || !P.alive || P.locked || G.time < a.sulk || !calm()) return;
    const at = P.speed > 0.6 ? ((a.pos.x - P.pos.x) * P.vel.x + (a.pos.z - P.pos.z) * P.vel.z) / (d * P.speed || 1) : 0; if ((P.charging && d < 24 && at > 0) || (P.speed > 7 && d < 19 && at > 0.4)) { G.events.emit('cow:snub', { cow: a, reason: 'fast' }); return a.spook(P.pos, 3, COWS.fast); }
    if (d > 17) return; if (!likes()) { if (G.time > a.rude) soap(); return; }
    if (bearing(a, P) > 2.3 && d < 6 && P.speed > 0.4) { if (a.say(COWS.behind)) a.judgeT = 2; }
    if (a.state !== 'curious') { const first = !a.met; a.met = true; a.set('curious', 60); a.say(first ? COW.shy : COWS.curious, { force: first }); if (first) G.events.emit('hearts', { x: a.pos.x, y: a.pos.y + 2.3, z: a.pos.z, n: 1 }); }
  }
  const wild = {
    graze(dt) { a.act = 'graze'; stand(G, a, dt); if (a.t > a.dur) next(); },
    listen(dt) { a.act = 'idle'; a.alert = 0.7; a.look ??= { x: a.pos.x + R().range(-20, 20), z: a.pos.z + R().range(-20, 20) }; stand(G, a, dt); if (a.t > a.dur) next(); },
    rest(dt) { a.act = 'lie'; stand(G, a, dt); if (a.t > a.dur) next(); },
    wander(dt) { if (travel(G, a, dt, a.goal.x, a.goal.z, 1.4) < 1.6 || a.t > a.dur) next(); },
    call(dt) { a.act = 'call'; a.look = P.pos; stand(G, a, dt); if (!a.beat && a.t > 0.3) { a.beat = 1; a.voice(); } if (a.t > 2.8) { if (a.keen && likes()) { a.keen = false; a.set('come', 25); } else next(); } },
    /** Answering a bellow in person. */
    come(dt) { a.alert = 0.7; a.look = P.pos; if (dist(a, P) < 13 || a.t > a.dur) return a.set('curious', 30); travel(G, a, dt, P.pos.x, P.pos.z, 1.8); },
    /** Interested, and not going to admit it. If you stand still she closes the last few metres herself. */
    curious(dt) {
      const d = dist(a, P); a.alert = 0.8; a.look = P.eye; if (d > 32 || a.t > a.dur) return next(); if (P.speed < 0.5 && d > 4 && d < 20 && a.t > 1.4 && !F.phase) { a.act = 'go'; travel(G, a, dt, P.pos.x, P.pos.z, 1.15, { near: 3.6 }); a.alert = 0.8; } else { a.act = d < 9 && a.t % 5 > 3.2 ? 'sniff' : 'idle'; stand(G, a, dt, heading(a, P), 1.2); }
    },
    snub(dt) { a.look = a.t < 1 ? P.eye : null; if (a.t < 0.7) { a.act = 'idle'; return stand(G, a, dt); } if (travel(G, a, dt, a.goal.x, a.goal.z, 1.9) < 1.2 || a.t > a.dur) next(); },
    /** Back turned, chewing at you. */
    sulk(dt) { a.look = null; if (a.t < 8 && dist2(a.pos.x, a.pos.z, a.goal.x, a.goal.z) > 1.5) travel(G, a, dt, a.goal.x, a.goal.z, 2.1); else { a.act = 'graze'; stand(G, a, dt, heading(P, a), 0.8); } if (G.time > a.sulk) next(); },
  };
  /** Moods that beat everything else, hers or the herd's. */
  const moods = {
    spooked(dt) { a.alert = 1; a.look = null; travel(G, a, dt, a.goal.x, a.goal.z, 9.6, { accel: 8, turn: 3.4, arrive: false, wade: 1.2 }); if (a.t > a.dur) { a.look = P.pos; a.set('listen', 3); } },
    /** You hit her. She would like a moment. */
    scold(dt) { a.act = 'idle'; a.alert = 1; a.look = P.eye; stand(G, a, dt, heading(a, P), 2.4); if (a.t > a.dur) next(); },
    /** We were dancing. */
    furious(dt) {
      const h = a.target; if (!h || h.removed || !h.alive || h.launchedAt || a.t > 12) { a.target = null; return next(); } const d = dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.alert = 1; a.look = h.pos;
      if (d > 2.4) travel(G, a, dt, h.pos.x, h.pos.z, 10.5, { accel: 9, turn: 3.6, arrive: false, near: 0.2, wade: 1.1 }); else kick(h, 0.62);
    },
    /** Hind legs. Turns her back first, which is the only warning. */
    kick(dt) { a.act = 'kick'; stand(G, a, dt); a.yaw = wrapPi(a.yaw + wrapPi(a.stern - a.yaw) * Math.min(1, dt / Math.max(dt, 0.2 - a.t))); /* whirls round, then lets fly */ if (!a.beat && a.t > 0.24) { a.beat = 1; const h = a.target, dx = h.pos.x - a.pos.x, dz = h.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 4 && h.alive) { G.combat.hit(h, { kind: 'kick', power: a.force, dirX: dx / d, dirZ: dz / d, by: a }); K.dust(h.pos.x, h.pos.z, 10); if (a.far < 40) { G.hitstop(50); G.shake(0.35, 0.25); } if (h.kind === 'hunter') { a.cross = 0; a.soft = Math.max(a.soft, 0.15); G.events.emit('cow:kick', { cow: a, target: h }); K.later(1, () => a.say(COWS.kicked, { force: true }), a); } else if (G.rng.chance(0.45)) a.say(COWS.defend, { force: true }); } } if (a.t > 0.9) { a.kickT = 5; a.target = null; next(); } },
  };
  function kick(h, power) { a.target = h; a.force = power; a.stern = yawTo(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.speed = 0; a.set('kick', 1); }
  a.kick = (h, power = 0.45) => { if (a.kickT <= 0 && a.state !== 'kick' && a.state !== 'dance') kick(h, power); };
  /** Annoyed at one man in particular, or, failing that, at the next one. */
  a.rage = (h) => { a.cross = G.time + 90; const near = h && h.alive && dist(a, h) < 70 && h.pos.y - G.terrain.heightAt(h.pos.x, h.pos.z) < 1.4; if (near) { a.target = h; a.set('furious', 12); } else next(); };
  function grudges() { if (G.time > a.cross || a.state === 'furious' || a.state === 'kick' || a.state === 'dance') return; for (const h of G.actors) if (h.kind === 'hunter' && h.alive && !h.launchedAt && dist(a, h) < 22 && h.pos.y - a.pos.y < 2) { a.target = h; a.set('furious', 12); return; } }

  /** Bellow within earshot. She answers when she feels like it, which is usually after about two seconds. */
  a.hear = (d) => { if (a.family || a.follow || d > 280 || !calm() || G.time < a.sulk) return; K.later(R().range(1.3, 2.6), () => { if (!a.follow && calm() && a.state !== 'curious') { a.keen = d < 95 && likes(); a.set('call', 3); } }, a); };
  a.onHit = (h) => {
    if (h.by !== P) return { launch: false }; if (a.state === 'dance' || a.state === 'kick') return { absorb: true }; K.dust(a.pos.x, a.pos.z, 8); def.love = Math.max(0.1, (def.love ?? 0.5) - 0.12); G.events.emit('cow:hurt', { cow: a, family: !!a.family }); a.say(COWS.hurt, { force: true });
    if (!a.family) { if (dist(a, P) < 4 && G.rng.chance(0.6)) { P.hurt(Math.min(6, Math.max(0, P.hp - 12)), { from: a.pos, by: a, kind: 'kick' }); const y = heading(a, P); P.vel.x += fwdX(y) * 6; P.vel.z += fwdZ(y) * 6; a.yaw = wrapPi(y + Math.PI); a.set('scold', 1.6); a.act = 'kick'; } a.sulk = G.time + 30; K.later(0.9, () => a.spook(P.pos, 4, null), a); } else a.set('scold', 3);
    return { absorb: true };
  };
  a.inter = G.interact.add({ at: a.pos, r: 4.4, prio: 2, hold: 1, label: 'Introduce yourself', can: () => !a.follow && calm() && P.speed < 3 && !F.phase && G.time > a.sulk && !court.cow, done: () => { if (likes()) court.start(a); else soap(); } });
  a.next = next;
  const end = a.dispose; a.dispose = () => { G.interact.remove(a.inter); end(); };
  a.update = (dt0) => {
    a.busy = a.follow || a.state === 'dance' || a.state === 'furious'; a.intangible = !!a.family && !a.fair; const dt = pace(G, a, dt0); if (!dt) return; a.t += dt; a.kickT = Math.max(0, a.kickT - dt); grudges();
    if (a.state !== 'dance') {
      if (moods[a.state]) moods[a.state](dt); else if (a.follow) { herd.steer(a, dt); if ((a.chat -= dt) < 0) { a.chat = R().range(45, 100); if (!P.locked && !herd.scare && !herd.alarm) a.say(COW.family, { far: 25 }); } }
      else { (wild[a.state] || next)(dt); judge(dt); if (G.env.season === 0 && (a.callT -= dt) < 0) { a.callT = R().range(38, 70); if (calm() && a.state !== 'curious' && a.state !== 'come') a.set('call', 3); } }
      K.hooves(a, dt, 0.4); elbow(G, a, 0.6);
    }
    show(G, a, dt);
  };
  next(); a.t = R().range(0, a.dur * 0.8); return a;
}
