// A resident bull. Most of the day he eats, polishes his antlers and shouts at nothing. Then you walk in.
// This file moves him; the referee (phases, score, HUD) is game/fight.js and the antler lock is lock.js.
import { clamp, damp, fwdX, fwdZ, dist2, smooth, yawTo } from '../../core/math.js';
import { TERRITORIES, WALLOWS } from '../../world/layout.js';
import { RIVAL, inOwnWords } from '../../content/moose.js';
import { makeBody, travel, stand, step, turnTo, show, pace, elbow, dist, heading, bearing } from './body.js';
import { HABITS } from './habits.js';
import { BULL } from './lines.js';

/** States in which he cannot defend himself: a hit counts as a flank hit wherever it lands. */
const OPEN = { dazed: 1, stagger: 1, preen: 1, flinch: 1, thrown: 1 };

export function makeRival(G, K, F, def, x, z) {
  const P = G.player, R = () => G.rng, habit = HABITS[def.t] || {}, lv = def.level || 1, home = TERRITORIES[def.t] || { x, z }, heavy = Math.sqrt((def.mass || 400) / 400);
  const a = makeBody(G, 'bull', def, x, z, { scale: clamp(0.85 + def.mass / 2600, 0.9, 1.2), radius: 0.85 + def.mass / 2600, agility: 2.2 / heavy, draft: habit.bog ? 1.6 : 1.42, antlers: { size: def.size, points: def.points, seed: def.t * 7 + 3, velvet: G.env.season >= 2 ? 1 : 0 } });
  Object.assign(a, { rival: def, habit, heavy, massK: 5, title: def.title, fighting: false, anger: 0, tired: 0, grudge: 0, calm: 0, bruise: 0, beaten: 0, gone: false, goal: { x, z }, tree: null, scent: { kind: 'rival', lines: def.scent || habit.scent || ['Mud.', 'Confidence.'] } });

  /** Some of them do not talk. */
  a.talk = (lines, o) => K.speak(a, habit.mute && !o?.last ? ['...'] : inOwnWords(def, lines), o);
  /** A shout or a grunt anyone can hear. The compass remembers where a shout came from. */
  a.voice = (what) => { if (habit.mute) return; if (what === 'bellow') a.known = Math.max(a.known, G.time + 8); G.events.emit('rival:' + what, { x: a.pos.x, y: a.pos.y + 1.7 * a.scale, z: a.pos.z, actor: a }); };
  a.open = () => !!OPEN[a.state];
  const near = (p, r) => { const q = G.director.clearSpot(p.x, p.z, 12, r); a.goal.x = q.x; a.goal.z = q.z; };

  // ---------- an ordinary day ----------
  const next = () => {
    const rut = G.env.season === 0, late = G.env.night > 0.5; a.look = null; a.nod = a.tilt = a.push = 0; a.alert = 0.1; a.tree = null;
    const id = R().weighted([{ id: 'graze', w: 5 }, { id: 'patrol', w: 3 }, { id: 'totree', w: rut ? 3 : 1 }, { id: 'call', w: rut && a.far < 260 ? 2.5 : 0.3 }, { id: 'tomud', w: rut ? 1 : 0.4 }, { id: 'rest', w: late ? 6 : 1 }, { id: 'listen', w: 2 }]).id;
    if (id === 'patrol') near(home, 58);
    else if (id === 'totree') { let best = null, bd = 28; for (const it of G.colliders.query(a.pos.x, a.pos.z, 24)) if (it.kind === 'tree' && it.r > 0.07 && it.r < 0.3 && !it.soft) { const d = dist2(it.x, it.z, a.pos.x, a.pos.z) + R().range(0, 8); if (d < bd) { bd = d; best = it; } } if (!best) return a.set('graze', R().range(6, 12)); a.tree = best; }
    else if (id === 'tomud') { const w = WALLOWS.find((q) => dist2(q.x, q.z, home.x, home.z) < 130); if (!w) return a.set('graze', R().range(6, 12)); a.goal.x = w.x; a.goal.z = w.z; }
    a.set(id, { graze: R().range(8, 20), rest: R().range(14, 30), listen: R().range(2, 4) }[id] || 40);
  };
  const life = {
    graze(dt) { a.act = 'graze'; stand(G, a, dt); if (a.t > a.dur) next(); },
    listen(dt) { a.act = 'idle'; a.alert = 0.6; a.look ??= { x: a.pos.x + R().range(-20, 20), z: a.pos.z + R().range(-20, 20) }; stand(G, a, dt); if (a.t > a.dur) next(); },
    patrol(dt) { if (travel(G, a, dt, a.goal.x, a.goal.z, 1.5, { wade: habit.bog ? 1.3 : 0.7 }) < 2 || a.t > a.dur) next(); },
    rest(dt) { a.act = 'lie'; stand(G, a, dt); if (a.t > a.dur) next(); },
    call(dt) { a.act = 'call'; stand(G, a, dt); if (!a.beat && a.t > 0.25) { a.beat = 1; a.voice('bellow'); K.steam(a, 7, 1.4); } if (a.t > 2.6) next(); },
    totree(dt) { const t = a.tree; if (!t || a.t > a.dur) return next(); if (travel(G, a, dt, t.x, t.z, 1.5, { near: t.r + 1.95 * a.scale }) <= t.r + 2.05 * a.scale) a.set('rub', R().range(4, 9)); },
    /** Antlers against bark, back and forth. The tree takes it personally. */
    rub(dt) {
      const t = a.tree; a.act = 'lock'; a.push = Math.sin(a.t * 5) * 0.5; a.tilt = Math.sin(a.t * 2.5) * 0.12; stand(G, a, dt, yawTo(a.pos.x, a.pos.z, t.x, t.z));
      if (a.t > a.beat * 0.8) { a.beat = (a.beat || 0) + 1; if (a.far < 90) { G.veg.shake?.(t.ref, 0.25); G.fx.burst({ x: t.x, y: a.pos.y + 1.4, z: t.z, n: 3, kind: 'chip', color: [0.4, 0.3, 0.2], size: 0.07, speed: 1.6, life: 0.9, gravity: -8, ground: true }); } }
      if (a.t > a.dur) next();
    },
    tomud(dt) { if (travel(G, a, dt, a.goal.x, a.goal.z, 1.7) < 2) a.set('mud', R().range(5, 9)); else if (a.t > a.dur) next(); },
    mud(dt) { a.act = a.t < 1.6 ? 'paw' : 'lie'; stand(G, a, dt); if (a.t > (a.beat || 0) * 0.7) { a.beat = (a.beat || 0) + 1; if (a.far < 70) G.fx.burst({ x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z, n: 5, kind: 'chip', color: [0.13, 0.1, 0.07], size: 0.13, speed: 2.6, up: 1.2, life: 0.9, gravity: -9, ground: true }); } if (a.t > a.dur) next(); },
    /** Somebody bellowed in his valley. He would like a word. */
    seek(dt) { a.act = 'go'; a.alert = 0.8; if (dist(a, P) < 34 || a.t > 16) return next(); travel(G, a, dt, a.goal.x, a.goal.z, 4.5, { wade: 1 }); },
    /** Out of the valley, or at least out of the picture. */
    flee(dt) {
      a.alert = 1; a.look = null; const d = dist(a, P); if (!a.beat) { a.beat = 1; const h = heading(P, a) + R().range(-0.5, 0.5); a.goal.x = a.pos.x + fwdX(h) * 400; a.goal.z = a.pos.z + fwdZ(h) * 400; }
      travel(G, a, dt, a.goal.x, a.goal.z, Math.min(10.5, 3 + a.t * 6), { accel: 9, wade: 1.6, turn: 3, arrive: false });
      if (d > 190 || a.t > 26 || (d > 55 && a.t > 5 && G.sight({ x: a.pos.x, y: a.pos.y + 1.6, z: a.pos.z }, P.eye) < 0.05)) a.gone = true;
    },
  };

  // ---------- noticing you ----------
  let noticeT = R().range(0, 0.4);
  const eye = { x: 0, y: 0, z: 0 };
  function notice(dt) {
    if ((noticeT -= dt) > 0) return; noticeT = 0.19; const d = dist(a, P); if (d > 62 || a.state === 'flee' || !F.free(a)) return;
    if (G.time < a.grudge) return; if (G.time < a.calm) { if (d < 13) F.challenge(a); return; }           // you walked off politely: he lets you pass
    const rut = G.env.season === 0, dull = a.state === 'graze' || a.state === 'rub' || a.state === 'mud' || a.state === 'rest' ? 0.55 : 1, w = G.u.uWind.value;
    const wind = ((a.pos.x - P.pos.x) * w[0] + (a.pos.z - P.pos.z) * w[1]) / (d || 1); if (d < 24 + 26 * w[2] && wind > 0.5 && (rut || d < 24)) return F.challenge(a);
    if (d < 9) return F.challenge(a); if (d > (rut ? 52 : 26)) return;
    eye.x = a.pos.x; eye.y = a.pos.y + 1.8 * a.scale; eye.z = a.pos.z; if (G.sight(eye, P.eye) * P.visibility * dull * (1.3 - d / 62) > 0.13) F.challenge(a);
  }
  /** A bellow within earshot. In the rut that is an appointment. */
  a.hear = (d) => { if (a.fighting || a.state === 'flee' || G.time < a.grudge) return; if (d < 62 && F.free(a)) return F.challenge(a); if (d < 150 && G.env.season === 0) { K.later(1.6, () => { if (!a.fighting) { a.goal.x = P.pos.x; a.goal.z = P.pos.z; a.set('seek', 16); a.voice('bellow'); } }, a); } };

  // ---------- the duel ----------
  const TELL = clamp(1.46 - 0.07 * lv, 1.0, 1.4) * (habit.paw ?? 1), TOP = clamp(10 + 0.36 * lv, 10, 13) * (habit.speed ?? 1), TURN = (2.7 / heavy) * (habit.turn ?? 1);
  const away = () => { a.side = R().sign(); };
  const again = (secs) => { a.look = P.pos; a.tilt = 0; a.nod = 0; a.set('size', secs ?? R().range(0.7, 1.7) * (1 - 0.45 * a.anger)); };
  /** Wind up for a charge. secs overrides the usual tell. */
  const paw = (secs = TELL * (1 - 0.12 * a.anger)) => { a.set('paw', secs); a.fake = !a.faked && !!habit.feint && R().chance(habit.feint); if (secs > 0.7) a.voice('snort'); };
  const crash = (hit) => {
    const it = hit.it, tree = it.kind === 'tree'; if (tree && it.r <= 0.135 && it.ref) { G.veg.topple?.(it.ref, fwdX(a.yaw), fwdZ(a.yaw), 1); a.speed *= 0.8; return; }
    if (!tree && it.ref?.onRam?.({ force: a.speed, nx: -hit.nx, nz: -hit.nz, power: 0.8, by: a, at: a.pos })?.gaveWay) { a.speed *= 0.7; return; }          // tents, fences, somebody's lunch
    if (tree && it.ref) G.veg.shake?.(it.ref, 1); const k = clamp(1 - a.far / 40); G.shake(0.9 * k, 0.4); K.dust(a.pos.x + fwdX(a.yaw) * 1.6, a.pos.z + fwdZ(a.yaw) * 1.6, 12, 0.8, 2.4); K.stars(a); G.events.emit('rival:crash', { x: it.x, y: a.pos.y + 1.2, z: it.z, actor: a, tree });
    a.kx = hit.nx * 3.5; a.kz = hit.nz * 3.5; a.speed = 0; a.set('dazed', habit.relentless ? 1.3 : 2); a.anger = Math.min(1, a.anger + 0.12); if (R().chance(0.6)) K.later(0.9, () => a.talk(BULL.dodge), a);
  };
  const duel = {
    /** Side-on, so you can see how much of him there is, head turned, not blinking. */
    stare(dt) {
      a.alert = 1; a.look = P.eye; const strolling = a.t % 6 > 3.4 && a.t % 6 < 5.2; a.act = strolling ? 'go' : 'idle'; const want = heading(a, P) + a.side * 1.22; if (strolling) { a.speed = damp(a.speed, 0.75, 3, dt); turnTo(a, want, 0.8, dt); step(G, a, dt); } else stand(G, a, dt, want, 1.3);
      a.tilt = damp(a.tilt, Math.sin(a.t * 0.9) * 0.05, 3, dt);
    },
    /** The walk. Stiff legs, antlers tipped this way and that so the light catches them. Then he turns and means it. */
    strut(dt) {
      a.alert = 1; a.look = P.eye; const d = dist(a, P), h = heading(a, P); if (a.t < 2.3) { turnTo(a, h + a.side * (d > 22 ? 0.95 : d < 9 ? 1.9 : 1.45), 1.5, dt); a.speed = damp(a.speed, 1.35, 4, dt); a.act = 'go'; a.tilt = Math.sin(a.t * 3.1) * 0.24; step(G, a, dt); if (!a.beat && a.t > 0.5) { a.beat = 1; a.voice('grunt'); } }
      else { a.tilt = damp(a.tilt, 0, 6, dt); a.act = 'toss'; a.nod = 0.2 * Math.sin((a.t - 2.3) * 7); stand(G, a, dt, h, 2.6); }
    },
    /** Between attacks: walk a bit of a circle, breathe, keep looking at you. */
    size(dt) {
      a.alert = 1; a.look = P.pos; const d = dist(a, P), h = heading(a, P);
      if (habit.bog && !a.patience) return bog(dt, d);
      if (d > 27) travel(G, a, dt, P.pos.x, P.pos.z, d > 40 ? 7 : 4.6, { arrive: false }); else if (d < 4.6 * a.scale && a.t > 0.35) { if (bearing(a, P) < 0.5) return a.set('hook', 0.52); stand(G, a, dt, h, TURN * 1.3); }
      else if (a.t < a.dur * 0.65) { turnTo(a, h + a.side * (d < 11 ? 1.5 : 1.0), TURN * 0.8, dt); a.act = 'go'; a.speed = damp(a.speed, 2.1, 4, dt); step(G, a, dt); if (a.bump) away(); } else stand(G, a, dt, h, TURN);
      if (a.t > a.dur && d < 30 && bearing(a, P) < 0.35) { if (habit.leans || F.t > 38) return a.set('lean', 7); if (d < 5.5) return a.set('hook', 0.52); if (lv < 4 || a.t > a.dur + 2.5 || lane()) paw(); }
    },
    paw(dt) {
      const k = clamp(a.t / a.dur); a.act = 'paw'; a.alert = 1; a.look = k < 0.8 ? P.pos : null; a.nod = -0.4 * k; F.wind(k); a.speed = damp(a.speed, 0, 8, dt);
      if (k < 0.82) turnTo(a, heading(a, P), TURN * (a.again ? 1.5 : 1), dt); else a.turn = 0; step(G, a, dt);          // the last fifth is a promise: this way
      if (a.t > (a.beat || 0) * 0.42) { a.beat = (a.beat || 0) + 1; K.dust(a.pos.x + fwdX(a.yaw) * 1.1, a.pos.z + fwdZ(a.yaw) * 1.1, 6, 0.5, 2); K.steam(a, 4); G.events.emit('rival:paw', { x: a.pos.x, z: a.pos.z, actor: a, k }); }
      if (k >= 1) { a.run = 0; a.passed = false; a.reach = dist(a, P); a.flinchy = !!habit.flinch && R().chance(0.5); a.set('charge', 3); a.voice('charge'); if (!a.again && !a.fake) a.talk(RIVAL.charge, { far: 50 }); }
    },
    charge(dt) {
      a.act = 'charge'; a.nod = -0.45; a.look = null; const d = dist(a, P), dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, along = dx * fwdX(a.yaw) + dz * fwdZ(a.yaw); a.speed = Math.min(TOP, a.speed + 24 * dt);
      if (a.t < 0.14) F.wind(1); if (d > 9 && along > 0) turnTo(a, yawTo(a.pos.x, a.pos.z, P.pos.x + P.vel.x * 0.12, P.pos.z + P.vel.z * 0.12), 0.45 + 0.05 * lv, dt); else a.turn = 0;
      step(G, a, dt); a.run += a.speed * dt; if (a.bump) { crash(a.bump); if (a.state !== 'charge') return; }
      if (a.fake && a.run > 4.2) { a.fake = false; a.faked = true; a.set('feint', 0.75); K.dust(a.pos.x + fwdX(a.yaw) * 1.5, a.pos.z + fwdZ(a.yaw) * 1.5, 8); return a.talk(habit.says.feint, { force: true }); }
      if (a.flinchy && d < 6.5) { a.set('flinch', 1.35); K.dust(a.pos.x + fwdX(a.yaw) * 1.4, a.pos.z + fwdZ(a.yaw) * 1.4, 9); return a.talk(habit.says.flinch, { force: true }); }
      if (F.reach(a, 1.25)) return F.contact(a, 1);
      if (!a.passed && along < 0.6 && d < 4.2) { a.passed = true; F.dodged(a, d); }
      if (along < -1.6 || a.run > a.reach + 13 || a.t > a.dur || G.terrain.waterDepthAt(a.pos.x, a.pos.z) > (habit.bog ? 1.5 : 1.1)) { a.faked = false; a.set('overshoot', 0.75); }
    },
    /** Missed. All that weight has to go somewhere first. */
    overshoot(dt) { a.act = 'go'; a.nod = 0; a.look = null; a.speed = damp(a.speed, 1.2, 2.6, dt); a.turn = 0; step(G, a, dt); if (a.bump && a.speed > 4) return crash(a.bump); if (a.t > a.dur) recover(); },
    dazed(dt) { a.act = a.t < 0.5 ? 'hit' : 'shake'; a.nod = -0.2 + 0.12 * Math.sin(a.t * 5); a.tilt = 0.14 * Math.sin(a.t * 3.4); a.look = null; stand(G, a, dt); if (a.t > (a.beat || 0) * 0.55) { a.beat = (a.beat || 0) + 1; K.stars(a); } if (a.t > a.dur) again(0.5); },
    stagger(dt) { a.act = 'hit'; a.look = null; stand(G, a, dt); if (a.t > a.dur) { if (habit.vain && R().chance(0.55)) { a.set('preen', 1.8); a.talk(habit.says.preen); } else again(0.4); } },
    /** Checks whether they are still even. */
    preen(dt) { a.act = 'idle'; a.nod = 0.3; a.tilt = Math.sin(a.t * 3.2) * 0.35; a.look = null; stand(G, a, dt); if (a.t > a.dur) again(0.3); },
    flinch(dt) { a.act = 'idle'; a.nod = -0.35; a.tilt = damp(a.tilt, 0.45 * a.side, 10, dt); a.look = null; stand(G, a, dt, a.t < 0.4 ? heading(a, P) + a.side * 1.3 : undefined, 3.2); if (a.t > a.dur) again(0.5); },
    feint(dt) { a.act = 'idle'; a.nod = 0.15; a.look = P.eye; stand(G, a, dt, heading(a, P), 3); if (a.t > a.dur) paw(0.5); },
    /** Close quarters: a dip of the head, then a short lunge. */
    hook(dt) {
      const k = clamp(a.t / a.dur); a.look = P.pos; F.wind(k); if (k < 1) { a.act = 'paw'; a.nod = -0.45 * k; a.tilt = a.side * 0.3 * k; stand(G, a, dt, heading(a, P), TURN); return; }
      a.act = 'charge'; a.nod = -0.4; a.tilt = damp(a.tilt, -a.side * 0.3, 14, dt); a.speed = a.t < a.dur + 0.25 ? 7.5 : damp(a.speed, 0, 9, dt); a.turn = 0; step(G, a, dt);
      if (a.t < a.dur + 0.3 && F.reach(a, 1.25)) return F.contact(a, 0.55); if (a.t > a.dur + 0.65) again(0.8);
    },
    /** No run-up. He just arrives, and keeps arriving. */
    lean(dt) {
      const d = dist(a, P); a.look = P.pos; a.nod = -0.25; F.wind(clamp(1 - (d - 3) / 12)); if (!a.beat) { a.beat = 1; if (habit.leans) a.talk(habit.says.lean, { force: true }); } travel(G, a, dt, P.pos.x, P.pos.z, Math.min(4.2, 2.6 + a.t * 0.35), { arrive: false, near: 0.1, turn: TURN * 0.7 });
      if (d < 3.3 * a.scale && F.reach(a, 1.0)) return F.contact(a, 0.35); if (a.t > a.dur) again(1);
    },
    /** Struck by a full charge from the front. Handled by lock.js, which moves both of you. */
    lock() { a.act = 'lock'; a.look = null; a.alert = 1; },
    /** Over he goes, all legs, like a table. Then he is up again and has somewhere to be. */
    thrown(dt) {
      const t = a.t, over = smooth(0.02, 0.38, t) * (1 - smooth(0.98, 1.42, t)); a.act = t < 1.3 ? 'tumble' : 'idle'; a.look = null; a.speed = 0; a.tilt = a.roll = 1.38 * over * a.side; step(G, a, dt); a.lift = 0.42 * a.scale * over + 0.7 * Math.sin(Math.PI * clamp(t / 0.36));
      if (t < 1 && t > (a.beat || 0) * 0.09) { if (a.beat === 4) { G.shake(0.7 * clamp(1 - a.far / 30), 0.4); K.dust(a.pos.x, a.pos.z, 22, 1.2, 3); } a.beat = (a.beat || 0) + 1; K.dust(a.pos.x, a.pos.z, 5, 0.8, 1.6); }
    },
    /** Won. Enjoys it. */
    pose(dt) { a.look = P.eye; a.act = a.t < 0.5 ? 'idle' : a.t < 2.7 ? 'call' : 'idle'; stand(G, a, dt, heading(a, P) + a.side * 0.5, 1.4); if (!a.beat && a.t > 0.6) { a.beat = 1; a.voice('bellow'); K.steam(a, 8, 1.5); } },
    /** Business with a third party. */
    punish(dt) {
      const h = a.target; if (!h || h.removed || !h.alive || h.launchedAt || a.t > a.dur) return F.resume(); const d = dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.look = h.pos; if (a.t < 1.15) { a.act = 'idle'; a.alert = 1; return stand(G, a, dt, yawTo(a.pos.x, a.pos.z, h.pos.x, h.pos.z), 3.4); }
      a.nod = d < 14 ? -0.4 : 0; travel(G, a, dt, h.pos.x, h.pos.z, 12.5, { accel: 11, arrive: false, near: 0.2, wade: 1.2, turn: 3 }); if (d < 16) a.act = 'charge';
      if (d < 2.5 * a.scale) { K.dust(h.pos.x, h.pos.z, 10); G.combat.hit(h, { kind: 'charge', power: 0.72, dirX: fwdX(a.yaw), dirZ: fwdZ(a.yaw), by: a }); if (a.far < 60) { G.hitstop(70); G.slowmo(0.3, 0.3, 0.5); } a.speed *= 0.4; F.resume(true); }
    },
  };
  /** After a miss: some come straight back, some have to turn the whole ship round first. */
  function recover() {
    if (habit.twice && !a.again) { a.again = true; paw(0.62); return a.talk(habit.says.twice, { force: true }); }
    a.again = false; a.tired = Math.min(1, a.tired + 0.06); if (habit.relentless) return paw(TELL * 0.8); again(R().range(0.5, 1.1));
  }
  /** Steve waits in the wet, where he is a boat and you are not. Sooner or later he gets bored and comes out. */
  function bog(dt, d) {
    if (a.wet === undefined) { a.wet = null; let deep = 0.25; for (let i = 0; i < 40; i++) { const h = i * 2.4, r = 3 + i, X = a.pos.x + Math.cos(h) * r, Z = a.pos.z + Math.sin(h) * r, w = G.terrain.waterDepthAt(X, Z); if (w > deep && w < 1.25) { deep = w; a.wet = { x: X, z: Z }; } } a.wait = 0; }
    const w = a.wet; a.wait += dt; if (!w || a.wait > 13) { a.patience = 1; return; } if (dist2(a.pos.x, a.pos.z, w.x, w.z) > 2.5) return travel(G, a, dt, w.x, w.z, 4.5, { wade: 1.4 });
    stand(G, a, dt, heading(a, P), TURN); a.act = 'idle'; if (a.wait > 1.5 && a.t > (a.beat || 0)) { a.talk(habit.says.bog, { force: !a.beat }); a.beat = a.t + 5; } if (d < 17 && a.t > a.dur && bearing(a, P) < 0.35) { if (d < 5.5) a.set('hook', 0.52); else paw(); }
  }
  /** Is there a clean run at you, or a tree in the way? Only the older ones check. */
  function lane() { const h = heading(a, P), d = dist(a, P); return !G.colliders.raycast(a.pos.x, a.pos.y + 1, a.pos.z, fwdX(h), 0, fwdZ(h), d, LANE); }

  a.start = (state, secs) => { a.fighting = true; a.patience = 0; a.wet = undefined; a.again = a.faked = false; a.set(state, secs); };
  a.stop = (state) => { a.fighting = false; a.look = null; a.nod = a.tilt = a.push = a.lift = 0; if (state) a.set(state, 12); else next(); };
  a.again = false; a.resume = again; a.windUp = paw;

  a.onHit = (h) => F.hit(a, h);
  a.update = (dt0) => {
    a.busy = a.fighting; const dt = pace(G, a, dt0); if (!dt) return; a.t += dt; const s = a.fighting ? duel : life; if (!s[a.state]) a.fighting ? again(0.5) : next(); s[a.state]?.(dt);
    if (!a.fighting) { notice(dt); a.anger = Math.max(0, a.anger - dt * 0.02); } F.bodies(a); if (a.state !== 'lock') { K.hooves(a, dt, heavy); elbow(G, a, 0.35); }
    show(G, a, dt);
  };
  next(); a.t = R().range(0, a.dur * 0.8); return a;
}
const LANE = { r: 0.7, skip: (it) => it.kind === 'tree' && it.r < 0.12 };
