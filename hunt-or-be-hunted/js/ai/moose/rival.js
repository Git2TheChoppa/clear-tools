// A resident bull. Most of the day he eats, polishes his antlers and shouts at nothing. Then you walk in.
// This file moves him. Who is in a fight, what a hit costs and what you get to see is up to the referee, game/fight.js.
import { clamp, damp, fwdX, fwdZ, dist2, smooth, wrapPi, yawTo } from '../../core/math.js';
import { TERRITORIES, WALLOWS } from '../../world/layout.js';
import { inOwnWords } from '../../content/moose.js';
import { makeBody, travel, stand, step, turnTo, show, pace, elbow, dist, heading, bearing } from './body.js';
import { HABITS } from './habits.js';
import { wings } from './flight.js';
import { BULL } from './lines.js';

/** States in which nothing protects him: whatever lands, counts. */
const OPEN = { stuck: 1, crashed: 1, primp: 1, shy: 1, sit: 1, dream: 1, done: 1 };
/** How far away he likes to be before he comes at you, how far from his middle his antlers reach (times his scale), and where he ends up when he has missed, m. */
export const RANGE = 10.5, REACH = 2.4, BEYOND = 6.5;
const LANE = { r: 0.7, skip: (it) => it.kind === 'tree' && it.r < 0.12 }, bump = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
/** Getting up, in three tries: [until, how far up]. */
const TRIES = [[0.35, 0.55], [0.5, 0.55], [0.65, 0.1], [1, 0.1], [1.4, 0.8], [1.55, 0.8], [1.7, 0.35], [1.9, 0.35], [2.3, 1]];

export function makeRival(G, K, F, def, x, z) {
  const P = G.player, T = G.terrain, E = G.events, R = () => G.rng, habit = HABITS[def.t] || HABITS[1], home = TERRITORIES[def.t] || { x, z }, heavy = Math.sqrt((def.mass || 400) / 400);
  const rack = { size: def.size, points: def.points, seed: def.t * 7 + 3, velvet: G.env.season >= 2 ? 1 : 0 };
  const a = makeBody(G, 'bull', def, x, z, { scale: clamp(0.85 + def.mass / 2600, 0.9, 1.2), radius: 0.85 + def.mass / 2600, agility: 2.2 / heavy, draft: habit.wet ? 1.6 : 1.42, antlers: rack });
  Object.assign(a, { rival: def, habit, heavy, rack, massK: habit.fly, title: def.title, fighting: false, losses: 0, walls: [], met: false, calm: 0, quiet: false, gone: false, down: false, haste: 1, shut: 0, peek: 0, glance: 0, goal: { x, z }, tree: null, scent: { kind: 'rival', lines: def.scent || habit.scent } });
  const W = wings(G, K, a);

  /** Some of them do not talk. */
  a.talk = (lines, o) => K.speak(a, habit.mute && !o?.last ? ['...'] : inOwnWords(def, lines), o);
  /** A shout or a grunt anyone can hear. The compass remembers where a shout came from. */
  a.voice = (what, more) => { if (habit.mute && what !== 'grunt') return; if (what === 'bellow') a.known = Math.max(a.known, G.time + 8); E.emit('rival:' + what, { x: a.pos.x, y: a.pos.y + 1.7 * a.scale, z: a.pos.z, actor: a, ...more }); };
  a.open = () => !!OPEN[a.state];
  /** How far p is from his flank or his forehead decides whether an antler reaches him, not how far it is from his middle. */
  a.girth = (p) => { const fx = fwdX(a.yaw), fz = fwdZ(a.yaw), dx = p.x - a.pos.x, dz = p.z - a.pos.z, s = clamp(dx * fx + dz * fz, -1.15 * a.scale, 1.5 * a.scale); return Math.hypot(dx - fx * s, dz - fz * s) < (P.charging ? 0.48 * a.scale + 0.9 : 2.1) ? 1.2 : -3; };
  const near = (p, r) => { const q = G.director.clearSpot(p.x, p.z, 12, r); a.goal.x = q.x; a.goal.z = q.z; };
  const ahead = (m) => [a.pos.x + fwdX(a.yaw) * m, a.pos.z + fwdZ(a.yaw) * m];

  // ---------- an ordinary day ----------
  const next = () => {
    const rut = G.env.season === 0, late = G.env.night > 0.5; a.look = null; a.nod = a.tilt = a.push = 0; a.alert = 0.1; a.tree = null;
    const id = R().weighted([{ id: 'graze', w: 5 }, { id: 'patrol', w: 3 }, { id: 'totree', w: rut ? 3 : 1 }, { id: 'call', w: rut && a.far < 260 ? 2.5 : 0.3 }, { id: 'tomud', w: rut ? 1 : 0.4 }, { id: 'rest', w: late ? 6 : 1 }, { id: 'listen', w: 2 }]).id;
    if (id === 'patrol') near(home, 34);
    else if (id === 'totree') { let best = null, bd = 28; for (const it of G.colliders.query(a.pos.x, a.pos.z, 24)) if (it.kind === 'tree' && it.r > 0.07 && it.r < 0.3 && !it.soft) { const d = dist2(it.x, it.z, a.pos.x, a.pos.z) + R().range(0, 8); if (d < bd) { bd = d; best = it; } } if (!best) return a.set('graze', R().range(6, 12)); a.tree = best; }
    else if (id === 'tomud') { const w = WALLOWS.find((q) => dist2(q.x, q.z, home.x, home.z) < 130); if (!w) return a.set('graze', R().range(6, 12)); a.goal.x = w.x; a.goal.z = w.z; }
    a.set(id, { graze: R().range(8, 20), rest: R().range(14, 30), listen: R().range(2, 4) }[id] || 40);
  };
  const life = {
    graze(dt) { a.act = 'graze'; stand(G, a, dt); if (a.t > a.dur) next(); },
    listen(dt) { a.act = 'idle'; a.alert = 0.6; a.look ??= { x: a.pos.x + R().range(-20, 20), z: a.pos.z + R().range(-20, 20) }; stand(G, a, dt); if (a.t > a.dur) next(); },
    patrol(dt) { if (travel(G, a, dt, a.goal.x, a.goal.z, 1.5, { wade: habit.wet || 0.7 }) < 2 || a.t > a.dur) next(); },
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
    seek(dt) { a.act = 'go'; a.alert = 0.8; if (dist(a, P) < 26 || a.t > 16) return next(); travel(G, a, dt, a.goal.x, a.goal.z, 4.5, { wade: 1 }); },
    /** He knows you are there. He would like you to know that he is. */
    show(dt) { a.alert = 1; a.look = P.eye; a.act = a.t < 2.6 ? 'call' : 'idle'; stand(G, a, dt, heading(a, P), 1.6); if (!a.beat && a.t > 0.25) { a.beat = 1; a.voice('bellow'); K.steam(a, 7, 1.4); } if (a.t > a.dur) next(); },
    /** Looks you up and down. */
    regard(dt) { a.act = 'take'; a.look = P.eye; stand(G, a, dt, heading(a, P), 1.4); if (a.t > a.dur) next(); },
    /** Out of the valley, or at least out of the picture. */
    flee(dt) {
      a.alert = 1; a.look = null; const d = dist(a, P); if (!a.beat) { a.beat = 1; const h = heading(P, a) + R().range(-0.5, 0.5); a.goal.x = a.pos.x + fwdX(h) * 400; a.goal.z = a.pos.z + fwdZ(h) * 400; }
      travel(G, a, dt, a.goal.x, a.goal.z, Math.min(10.5, 3 + a.t * 6), { accel: 9, wade: 1.6, turn: 3, arrive: false }); leaving(d, 5);
    },
    /** Beaten: across the picture, not away from it, head pulled over by the one antler he has left. Halfway he remembers his dignity. */
    exit(dt) {
      a.look = null; const d = dist(a, P); if (!a.beat) { a.beat = 1; const h = heading(P, a), s = Math.sign(wrapPi(a.yaw - h)) || a.side; a.way = h + s * 1.5; a.bend = s; }
      if (a.t < 3.6) { a.act = 'go'; a.tilt = 0.05 * a.bend; a.way += 0.12 * a.bend * dt; travel(G, a, dt, a.pos.x + fwdX(a.way) * 9, a.pos.z + fwdZ(a.way) * 9, 3.4, { arrive: false, turn: 2.6, wade: 1.4 }); }
      else if (a.t < 5.6) { if (a.beat === 1) { a.beat = 2; } a.act = 'take'; a.look = P.eye; stand(G, a, dt); if (a.beat === 2 && a.t > 4) { a.beat = 3; a.talk(habit.exit, { force: true, last: true, far: 200 }); a.way += Math.PI * 0.9 * a.bend; } }
      else { a.tilt = 0; travel(G, a, dt, a.pos.x + fwdX(a.way) * 12, a.pos.z + fwdZ(a.way) * 12, Math.min(9, 3 + (a.t - 5.6) * 1.2), { arrive: false, turn: 2.4, accel: 5, wade: 1.6 }); leaving(d, 9); }
    },
    /** He is not getting up again today. He does not mind. */
    stay(dt) { if (a.far > 120) a.gone = true; void dt; },
    /** Won. Chest out. */
    gloat(dt) { a.look = a.t < 1 ? P.eye : null; a.act = 'gloat'; stand(G, a, dt, heading(a, P) + a.side * 0.7, 1.4); if (!a.beat && a.t > 0.7) { a.beat = 1; a.voice('bellow'); K.steam(a, 8, 1.5); } if (a.t > a.dur) next(); },
  };
  const leaving = (d, after) => { if (d > 190 || a.t > 28 || (d > 45 && a.t > after && G.sight({ x: a.pos.x, y: a.pos.y + 1.6, z: a.pos.z }, P.eye) < 0.05)) a.gone = true; };

  // ---------- noticing you ----------
  let noticeT = R().range(0, 0.4), shown = 0, seen = 0;
  const eye = { x: 0, y: 0, z: 0 };
  /** Is he where you are looking, and is nothing in between? Nobody is challenged by somebody he cannot see. */
  function inView(d) {
    const off = Math.abs(wrapPi(heading(P, a) - P.yaw)), half = Math.atan(Math.tan((G.camera.fov * Math.PI) / 360) * G.camera.aspect); if (off > Math.min(0.61, half * 0.8)) return false;
    eye.x = a.pos.x; eye.y = a.pos.y + 1.8 * a.scale; eye.z = a.pos.z; return d < 7 || G.sight(eye, P.eye) > 0.3;
  }
  function notice(dt) {
    if ((noticeT -= dt) > 0) return; noticeT = 0.19; const d = dist(a, P); if (d > 62 || a.gone || a.down || a.quiet || F.phase || ['flee', 'exit', 'stay', 'gloat'].includes(a.state) || G.time < a.calm) return void (seen = 0);
    const rut = G.env.season === 0; if (!F.dares(a)) { if (d < 17 && !a.snubbed && inView(d) && !G.hud.fight) { a.snubbed = true; a.talk(habit.says.small || BULL.small, { force: true }); a.set('regard', 2.2); } return; }
    seen = d < (rut ? 24 : 18) && inView(d) && P.visibility > (d < 14 ? 0 : 0.12) ? seen + 1 : 0; if (seen >= 3 && F.free(a)) { seen = 0; return void F.challenge(a); }
    if (rut && d > 20 && d < 58 && G.time > shown && a.state !== 'seek' && F.free(a, true)) { shown = G.time + 17; a.set('show', 3.4); }                              // somewhere behind you, or behind a tree: he lets you know
  }
  /** A bellow within earshot. In the rut that is an appointment. */
  a.hear = (d) => {
    if (a.fighting || a.gone || a.down || F.phase || a.state === 'flee' || a.state === 'exit' || a.state === 'stay') return; if (d < 32) { a.quiet = false; a.calm = 0; if (F.free(a, true) && inView(d)) return void F.challenge(a, true); }
    if (!a.quiet && d < 150 && (G.env.season === 0 || d < 60)) K.later(1.2, () => { if (!a.fighting && !a.down && !a.quiet) { a.goal.x = P.pos.x; a.goal.z = P.pos.z; a.set('seek', 16); a.voice('bellow'); } }, a);
  };

  // ---------- the fight ----------
  /** Somewhere about ten metres from you with a clear run, dry and level, as near as possible to where he is and to where you are looking. */
  function spot() {
    const now = heading(P, a); let top = -1e9; for (let i = 0; i < 16; i++) {
      const h = now + (i & 1 ? -1 : 1) * Math.ceil(i / 2) * 0.38, X = P.pos.x + fwdX(h) * RANGE, Z = P.pos.z + fwdZ(h) * RANGE; if (X * X + Z * Z > 436 * 436) continue; const y = T.heightAt(X, Z);
      const hit = G.colliders.raycast(X, y + 1, Z, -fwdX(h), 0, -fwdZ(h), RANGE - 1.5, LANE), q = -1.1 * Math.abs(wrapPi(h - now)) - 0.5 * Math.abs(wrapPi(h - P.yaw)) - (T.waterDepthAt(X, Z) > 0.7 ? 6 : 0) - 1.4 * Math.max(0, Math.abs(y - P.pos.y) - 1.4) - (hit || thwarted(X, Z) ? 4 : 0) - R().range(0, 0.3); if (q > top) { top = q; a.goal.x = X; a.goal.z = Z; }
    }
  }
  /** He remembers what he has walked into: is one of those things on the way from (x, z) to you? */
  const thwarted = (x, z) => a.walls.some((b) => { const dx = P.pos.x - x, dz = P.pos.z - z, l = Math.hypot(dx, dz) || 1, s = ((b.x - x) * dx + (b.z - z) * dz) / l; return s > -1 && s < l + 0.5 && Math.abs((b.x - x) * dz - (b.z - z) * dx) / l < b.r + 0.75 * a.scale; });
  /** Nothing between him and you that would stop a bull. */
  const clear = (d) => { const h = heading(a, P); return !thwarted(a.pos.x, a.pos.z) && !G.colliders.raycast(a.pos.x, a.pos.y + 1, a.pos.z, fwdX(h), 0, fwdZ(h), d - 1.5, LANE) && T.waterDepthAt(a.pos.x, a.pos.z) < 0.7; };
  /** Back out to where he can take a run at you. */
  const back = () => { a.nod = a.tilt = a.push = a.leg = 0; a.haste = 1; a.set('back', 3.4); };
  /** Digs. The next thing he does is come. */
  function dig(secs) { const s = (secs ?? habit.warn) * (a.angry ? 0.75 : 1); a.strokes = Math.max(1, Math.round(habit.paws * Math.min(1, s / habit.warn))); a.croaks = habit.frog && secs === undefined; a.set('paw', s + (a.croaks ? R().range(0.7, 1.5) : 0)); a.digs = s; if (!a.croaks) a.voice('snort'); }
  function go() {
    a.haste = 1; a.sworn = a.passed = a.dodged = a.hair = a.hopped = false; a.eta = 9; a.no++; a.ran = a.touch = 0; a.fake = !!habit.bluff && !a.faked && a.no > 1 && R().chance(habit.bluff); a.brakes = !!habit.shy && a.no > 1 && a.no % 2 === 0; a.set(habit.strolls ? 'stroll' : 'charge', 5); a.voice('charge'); F.off(a);
  }
  /** Something stopped him that was not you. */
  function crash(hit) {
    const it = hit.it, tree = it.kind === 'tree'; if (tree && it.ref && it.r <= (habit.fells ? 0.34 : 0.17)) { G.veg.topple?.(it.ref, fwdX(a.yaw), fwdZ(a.yaw), 1); a.speed *= 0.88; return false; }
    if (!tree && it.ref?.onRam?.({ force: a.speed, nx: -hit.nx, nz: -hit.nz, power: 0.8, by: a, at: a.pos })?.gaveWay) { a.speed *= 0.75; return false; }          // tents, fences, somebody's lunch
    if (tree && it.ref) G.veg.shake?.(it.ref, 1); K.dust(...ahead(1.6), 14, 0.8, 2.4); a.kx = hit.nx * 3; a.kz = hit.nz * 3; a.speed = 0; if (!a.walls.some((b) => b.x === it.x && b.z === it.z)) { a.walls.unshift({ x: it.x, z: it.z, r: Math.min(4, it.R || it.r || 1) }); a.walls.length = Math.min(4, a.walls.length); } a.set('crashed', 12); a.left = a.whole = 2.2; E.emit('rival:crash', { x: it.x, y: a.pos.y + 1.2, z: it.z, actor: a, tree }); F.opened(a); return true;
  }
  /** Counts down how long he cannot defend himself. Some of them are too polite, too vain or too comfortable to get up while you are winding up. */
  function clock(dt) { if (habit.waits && (P.winding || P.charging) && (a.held = (a.held || 0) + dt) < 5) return false; a.left -= dt; return a.left <= 0; }
  /** He cannot defend himself for a while, and this is what it looks like. */
  const exposed = (state, secs) => { a.set(state, 30); a.whole = a.left = F.patience(a, secs) + (a.hair ? 0.6 : 0); a.held = 0; };
  const fight = {
    /** Comes over to have a look at you. The rest of the ceremony is the referee's. */
    meet(dt) {
      a.alert = 1; a.look = P.eye; if (dist(a, P) > 11.5 && a.t < 6 && !a.beat) return void travel(G, a, dt, P.pos.x, P.pos.z, dist(a, P) > 17 ? 7 : 4.6, { near: 9, wade: habit.wet || 0.9, accel: 7 });
      a.beat = 1; a.act = 'idle'; stand(G, a, dt, heading(a, P) + a.side * 0.62, 2);
    },
    bellow(dt) { a.act = 'call'; a.alert = 1; a.look = null; stand(G, a, dt, heading(a, P) + a.side * 0.4, 1.6); if (!a.beat && a.t > 0.2) { a.beat = 1; a.voice('bellow', { crack: habit.blind }); K.steam(a, 9, 1.5); } if (a.t > 1.1) a.set('take', 30); },
    /** Looks at whoever holds the mouse. */
    take(dt) { a.act = 'take'; a.alert = 0.6; a.look = P.eye; stand(G, a, dt, heading(a, P) + a.side * 0.3, 2); },
    back(dt) {
      a.look = P.eye; a.alert = 1; if (!a.beat) { a.beat = 1; spot(); } const left = travel(G, a, dt, a.goal.x, a.goal.z, 9, { arrive: false, accel: 14, turn: 5.5, wade: habit.wet || 0.9 }); const d = dist(a, P); if (left < 2.2 || a.t > a.dur || (a.t > 2.5 && d < 7) || (d > RANGE - 1.2 && a.t > 0.6 && (a.gate = (a.gate || 0) + dt) > 0.15 && !(a.gate = 0) && clear(d))) a.set('face', habit.rest * R().range(0.5, 0.75));
    },
    /** Stands there and looks at you. Everybody needs a moment. */
    face(dt) {
      a.look = P.eye; a.alert = 1; a.act = 'idle'; a.nod = -0.12; const d = dist(a, P), h = heading(a, P); stand(G, a, dt, h, 6);
      if (T.waterDepthAt(P.pos.x, P.pos.z) > 1.05) return a.set('wait', 60); if (a.t < a.dur || !F.ready(a)) return; if (d > 15.5) return back();
      if (d < 7 && !habit.strolls) { a.blocked++; return a.blocked < 2 ? back() : shove(); } if (bearing(a, P) > (habit.strolls ? 0.3 : 0.6)) return;
      if (!clear(d)) { a.blocked++; return a.blocked < 3 ? back() : shove(); } a.blocked = 0; a.leg = 1; habit.strolls ? go() : dig();
    },
    wait(dt) { a.look = P.eye; a.act = 'idle'; a.alert = 0.8; stand(G, a, dt, heading(a, P), 2); if (!a.beat && a.t > 0.6) { a.beat = 1; a.talk(BULL.water, { force: true }); } if (T.waterDepthAt(P.pos.x, P.pos.z) < 0.9) back(); },
    /** The tell. Hoof, dust, eyes on you. Steve has a frog for this. */
    paw(dt) {
      a.alert = 1; a.look = P.eye; stand(G, a, dt, heading(a, P), 5); const from = a.dur - a.digs, t = a.t - from;
      if (t < 0) { a.act = 'idle'; a.nod = -0.5; return; }                                                                                                             // the frog has not said anything yet
      if (a.croaks) { a.croaks = false; a.nod = 0; const x = a.pos.x, y = a.pos.y + 1.95 * a.scale, z = a.pos.z; G.fx.burst({ x, y, z, n: 1, kind: 'chip', color: [0.2, 0.42, 0.1], size: 0.2, speed: 3, up: 2.2, life: 1, gravity: -9, ground: true }); E.emit('rival:croak', { x, y, z, actor: a }); G.say?.(a, 'Croak.', { kind: 'frog' }); a.voice('snort'); }
      a.act = 'paw'; a.haste = (a.strokes * 0.86) / a.digs; if (t > ((a.beat || 0) + 0.45) * (a.digs / a.strokes) && a.beat < a.strokes) { a.beat++; K.dust(...ahead(1.1), 9, 0.6, 2.2); K.steam(a, a.beat === a.strokes && habit.mute ? 9 : 4); E.emit('rival:paw', { x: a.pos.x, z: a.pos.z, actor: a, k: a.beat / a.strokes, last: a.beat === a.strokes }); }
      if (a.t >= a.dur) go();
    },
    charge(dt) {
      const d = dist(a, P), dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, along = dx * fwdX(a.yaw) + dz * fwdZ(a.yaw), top = habit.speed * (a.angry ? 1.15 : 1), gap = Math.max(0, along - REACH * a.scale); a.act = 'charge'; a.look = a.fake ? P.eye : null; a.nod = 0; a.speed = Math.min(top, a.speed + 24 * dt); a.shut = habit.blind && !a.passed ? 1 : 0; a.eta = gap / Math.max(a.speed, 0.7 * top);
      if (!a.sworn) { const lead = habit.leads ? Math.min(1.1, gap / Math.max(5, a.speed)) : 0; turnTo(a, yawTo(a.pos.x, a.pos.z, P.pos.x + P.vel.x * lead, P.pos.z + P.vel.z * lead), 2.2, dt); if (a.eta < F.window(a)) a.sworn = true; } else a.turn = 0;                 // from here on he goes where he goes
      step(G, a, dt); a.ran += a.speed * dt; trample(); if (a.bump && crash(a.bump)) return;
      if (a.fake && a.ran > 3.4) { a.fake = false; a.faked = true; K.dust(...ahead(1.5), 9); a.talk(habit.says.bluff, { force: true }); return a.set('bluff', 0.5); }
      if (a.brakes && along < 3.9 * a.scale) { a.brakes = false; a.speed = 0; K.dust(...ahead(1.4), 12); a.talk(habit.says.shy, { force: true }); exposed('shy', 2.2); return F.opened(a); }
      if (F.reach(a, dt)) return F.contact(a); if (along < 0.2) { a.faked = false; a.set('pass', 0.24); return F.passed(a); }
      if (a.t > a.dur || T.waterDepthAt(...ahead(1.5)) > (habit.wet || 1)) { a.faked = false; a.leg = 0; back(); }
    },
    /** Oh no. */
    pass(dt) { a.act = 'go'; a.look = P.eye; a.alert = 1; a.turn = 0; step(G, a, dt); trample(); if (a.bump && crash(a.bump)) return; if (a.t < a.dur) return; if ((habit.runs || 1) > a.leg) { a.leg++; return a.set('wheel', 2.4); } if (habit.sits) { a.talk(habit.says.sits, { force: true }); exposed('sit', habit.open); return F.opened(a); } if (habit.dreams) { exposed('dream', habit.open); return F.opened(a); } catches(habit.open); },
    /** Brakes, turns round where he is, and comes again. */
    wheel(dt) {
      a.look = P.eye; a.act = 'go'; if (!a.beat && a.speed > 1.2) { a.turn = 0; a.speed = Math.max(1.2, a.speed - 15 * dt); step(G, a, dt); if ((a.puff = (a.puff || 0) - dt) < 0) { a.puff = 0.07; K.dust(a.pos.x, a.pos.z, 3, 0.7, 1.5); } if (a.bump && a.speed > 4) crash(a.bump); return; }
      if (!a.beat) { a.beat = 1; if (habit.says.again) a.talk(habit.says.again, { force: true }); } a.speed = damp(a.speed, 0, 8, dt); turnTo(a, heading(a, P), 5.4, dt); step(G, a, dt); if (bearing(a, P) < 0.12 && F.ready(a)) habit.strolls ? go() : dig(habit.again);
    },
    /** Heh. */
    bluff(dt) { a.act = 'take'; a.look = P.eye; a.speed = 0; stand(G, a, dt, heading(a, P), 4); if (a.t > a.dur) { go(); a.fake = a.brakes = false; } },
    /** Nose down, antlers in, going nowhere. He pulls so many times, and the last time it works. */
    stuck(dt) {
      a.act = 'plough'; a.look = null; a.turn = 0; a.alert = 1; if (a.speed > 0.05) { a.speed = Math.max(0, a.speed - a.brake * dt); step(G, a, dt); if (a.bump && a.speed > 5) return void crash(a.bump); if ((a.puff -= dt) < 0) { a.puff = 0.05; const [X, Z] = ahead(1.5); K.dust(X, Z, 5, 0.7, 2.6); G.ground.mark?.(X, Z, a.yaw, 'drag'); G.veg.press?.(X, Z, 1.3, 40); } if (a.speed <= 0.05) { a.speed = 0; const [X, Z] = ahead(1.2); K.dust(X, Z, 20, 0.9, 3); G.veg.press?.(X, Z, 2, 60); } return; }
      step(G, a, dt); const over = clock(dt), each = a.whole / Math.max(1, habit.tugs), done = Math.max(0, a.whole - a.left), n = Math.floor(done / each), u = done - n * each; a.push = a.k = bump(u, each - 0.34, each - 0.14, each - 0.04, each + 0.06); if (a.k > 0.6 && a.tug !== n) { a.tug = n; a.voice('grunt'); K.dust(...ahead(1.3), 6, 0.5, 2); } if (over) { a.k = a.push = 0; K.dust(...ahead(1.3), 14, 0.7, 3.4); E.emit('fight:unstick', { rival: a }); back(); }
    },
    /** That was a tree. It was there yesterday as well. */
    crashed(dt) { a.act = 'dizzy'; a.look = null; stand(G, a, dt); if (clock(dt)) back(); },
    shy(dt) { a.act = 'cower'; a.look = null; stand(G, a, dt); if (clock(dt)) back(); },
    sit(dt) { a.act = 'puff'; a.look = null; a.speed = damp(a.speed, 0, 9, dt); a.turn = 0; step(G, a, dt); if (a.t > ((a.beat || 0) + 1) * 0.75) { a.beat++; K.steam(a, 5, 1.2); } if (clock(dt)) back(); },
    /** She used to like the horizon. */
    dream(dt) { a.act = 'gaze'; a.look = null; a.speed = damp(a.speed, 0, 5, dt); a.turn = 0; step(G, a, dt); if (clock(dt)) back(); },
    /** Are they still even? Somebody could use this moment. */
    primp(dt) { a.act = 'primp'; a.look = null; stand(G, a, dt, heading(a, P) + a.side * 0.2, 3); if (clock(dt)) { if (!F.even(a)) back(); } },
    /** Struck. Sits down, looks at you over his shoulder, gets up. */
    struck(dt) { a.act = a.t < 0.75 ? 'seat' : 'wobble'; a.look = a.t > 0.3 ? P.eye : null; stand(G, a, dt); if (a.t < 1.1) return; if (habit.vain && !a.angry && F.rival === a && F.left() > 1) { a.talk(habit.says.vain, { force: true }); exposed('primp', 1.6); return F.opened(a); } back(); },
    /** Hit, and nothing happens. It is on its way. */
    stone(dt) { a.act = 'statue'; a.look = null; stand(G, a, dt); if (a.t > a.dur) F.arrives(a); },
    /** No room for a run-up, or no wish for one. He just arrives, and keeps arriving. */
    stroll(dt) {
      const top = habit.strolls ? habit.speed : 3.8; if (a.leg === 9 && !a.sworn) {                                                                              // round whatever stands between you
        travel(G, a, dt, P.pos.x, P.pos.z, top, { arrive: false, accel: 7, turn: 2.6, near: 0.5, wade: habit.wet || 1 }); a.look = P.eye; a.alert = 0.7; if (!a.beat) { a.beat = 1; if (habit.says.stroll) a.talk(habit.says.stroll, { force: true }); } const d = dist(a, P); a.eta = Math.max(0, d - REACH * a.scale) / Math.max(a.speed, 0.7 * top); if (a.eta < F.window(a) && bearing(a, P) < 0.25 && clear(d)) a.sworn = true; if (a.t > a.dur) back(); return;
      }
      const along = (P.pos.x - a.pos.x) * fwdX(a.yaw) + (P.pos.z - a.pos.z) * fwdZ(a.yaw), gap = Math.max(0, along - REACH * a.scale); a.look = a.passed ? null : P.eye; a.alert = 0.7; a.speed = Math.min(top, a.speed + 7 * dt); a.eta = gap / Math.max(a.speed, 0.7 * top); a.act = a.sworn ? 'charge' : 'go';
      if (!a.beat) { a.beat = 1; if (habit.says.stroll) a.talk(habit.says.stroll, { force: true }); } if (!a.sworn) { turnTo(a, heading(a, P), habit.turn || 1.4, dt); if (a.eta < F.window(a)) a.sworn = true; } else a.turn = 0; step(G, a, dt); if (a.bump && a.bump.it.kind !== 'tree') crash(a.bump);
      if (F.reach(a, dt)) return F.contact(a); if (along < 0.2) { a.set('pass', habit.strolls && habit.runs > a.leg ? 1 : 0.3); return F.passed(a); } if (a.t > a.dur) back();           // far enough past you for another go
    },
    /** Antler to antler: clash.js moves both of you. */
    lock() { a.act = 'lock'; a.look = null; a.alert = 1; },
    /** Out of points. Nothing on him moves that does not have to. For the first second or so he staggers round you to where nothing stands behind him. */
    done(dt) {
      a.alert = 0.4; a.nod = 0; a.look = F.dread > 0 || a.t > 1.5 ? null : P.eye; if (a.t > 0.2 && a.t < 1.7 && !P.charging) { const x = P.pos.x + fwdX(a.line) * 4.4, z = P.pos.z + fwdZ(a.line) * 4.4, dx = x - a.pos.x, dz = z - a.pos.z, l = Math.hypot(dx, dz); if (l > 0.25) { const v = Math.min(3, 0.6 + l * 2); a.kx = (dx / l) * v; a.kz = (dz / l) * v; } }
      stand(G, a, dt, heading(a, P), 2.4); a.act = F.dread > 0 ? 'stunned' : 'dizzy'; a.k = F.dread; if (!a.beat && a.t > 0.7) { a.beat = 1; F.sheds(a); }
    },
    /** Nobody came. He falls over by himself. */
    timber(dt) { a.act = 'statue'; a.look = null; const k = clamp((a.t - 0.5) / 0.9); stand(G, a, dt); a.roll = a.tilt = 1.42 * k * k * a.side; a.lift = 0.4 * a.scale * k * k; if (k >= 1 && !a.beat) { a.beat = 1; a.down = true; K.dust(a.pos.x, a.pos.z, 24, 1.2, 3); G.veg.press?.(a.pos.x, a.pos.z, 2.4, 60); F.fell(a); } if (a.t > 3.6) { a.tilt = a.lift = 0; a.down = false; a.stop('exit', 60); } },
    flying(dt) { const b = W.fly(dt); if (b && !b.settled) return; if (b) W.settle(); G.veg.press?.(a.pos.x, a.pos.z, 2.3, 90); const t = W.down; a.set('lie', t + (W.wet ? 1.6 : W.how.lie === 'hiding' ? 3.2 : 2.6)); a.t = t; },
    /** Where he landed, as he landed. */
    lie(dt) { a.act = W.how.lie; a.look = null; a.speed = a.alert = 0; stand(G, a, dt); if (a.t < a.dur) return; if (habit.stays) return a.stop('stay', 999); a.set('rise', 2.3); },
    rise(dt) { a.act = a.up > 0.6 ? 'wobble' : W.how.lie; stand(G, a, dt); let t0 = 0, k0 = 0; for (const [t1, k1] of TRIES) { a.up = k0 + (k1 - k0) * smooth(t0, t1, a.t); if (a.t <= t1) break; t0 = t1; k0 = k1; } const n = a.t > 1.68 ? 2 : a.t > 0.62 ? 1 : 0; if (n > a.beat) { a.beat = n; K.dust(a.pos.x, a.pos.z, 12, 0.9, 2.2); E.emit('rival:thud', { x: a.pos.x, y: a.pos.y, z: a.pos.z, actor: a }); } if (a.t > a.dur) { a.up = 1; a.down = false; a.lift = 0; a.stop('exit', 60); } },
    /** You are the one lying there. He leans in over your forehead. */
    over(dt) { a.act = habit.sits ? 'puff' : 'idle'; a.alert = 0.4; a.look = null; a.speed = 0; stand(G, a, dt); },
    /** Business with a third party. */
    punish(dt) {
      const h = a.target; if (!h || h.removed || !h.alive || h.launchedAt || a.t > a.dur) return F.resume(); const d = dist2(h.pos.x, h.pos.z, a.pos.x, a.pos.z); a.look = h.pos; if (a.t < 1.15) { a.act = 'idle'; a.alert = 1; return stand(G, a, dt, yawTo(a.pos.x, a.pos.z, h.pos.x, h.pos.z), 3.4); }
      travel(G, a, dt, h.pos.x, h.pos.z, 12.5, { accel: 11, arrive: false, near: 0.2, wade: 1.2, turn: 3 }); if (d < 16) a.act = 'charge';
      if (d < 2.5 * a.scale) { K.dust(h.pos.x, h.pos.z, 10); G.combat.hit(h, { kind: 'charge', power: 0.72, dirX: fwdX(a.yaw), dirZ: fwdZ(a.yaw), by: a }); if (a.far < 60) { G.hitstop(70); G.slowmo(0.3, 0.3, 0.5); } a.speed *= 0.4; F.resume(true); }
    },
  };
  /** Too close, or trees everywhere: he leans on you from where he is. */
  function shove() { a.blocked = 0; a.leg = 9; a.haste = 1; a.sworn = a.passed = a.dodged = a.hair = a.hopped = false; a.eta = 9; a.no++; a.touch = 0; a.set('stroll', 8); F.off(a); }
  /** The front hooves catch. Some metres of furrow, and he ends up where you can see all of it. */
  function catches(secs) { exposed('stuck', secs); a.puff = 0; a.tug = -1; a.brake = (a.speed * a.speed) / (2 * Math.max(1.8, BEYOND - dist(a, P))); E.emit('fight:stuck', { rival: a, x: a.pos.x, z: a.pos.z }); F.opened(a); }
  /** He falls on his nose: you were what he was leaning on. */
  a.trip = (secs) => { a.hair = false; a.speed = 6; catches(secs); a.brake = 6; };
  /** Men who stand where he is running have a short morning. */
  function trample() { if (a.speed < 6) return; for (const h of G.actors) { if (h.kind !== 'hunter' || !h.alive || h.launchedAt || !h.launchable || h.perched) continue; const dx = h.pos.x - a.pos.x, dz = h.pos.z - a.pos.z, s = dx * fwdX(a.yaw) + dz * fwdZ(a.yaw); if (s < 0 || s > 2.4 * a.scale || Math.abs(dx * -fwdZ(a.yaw) + dz * fwdX(a.yaw)) > 1.1) continue; G.combat.hit(h, { kind: 'charge', power: 0.75, dirX: fwdX(a.yaw), dirZ: fwdZ(a.yaw), by: a }); } }

  a.start = (state, secs) => { a.fighting = true; a.no = a.leg = a.blocked = a.shut = a.peek = 0; a.angry = a.vained = a.faked = false; a.haste = 1; a.look = null; a.nod = a.tilt = a.push = 0; a.set(state, secs); };
  /** Back to an ordinary day, or to one of its states. */
  a.stop = (state, secs = 12) => { a.fighting = false; a.launchable = false; a.haste = 1; a.look = null; a.shut = a.peek = a.nod = a.tilt = a.push = a.k = 0; if (state) a.set(state, secs); else next(); };
  Object.assign(a, { back, dig, wings: W, resume: back });

  a.onHit = (h) => F.hit(a, h);
  a.update = (dt0) => {
    a.busy = a.fighting || a.down; const dt = pace(G, a, dt0); if (!dt) return; a.t += dt; const s = a.fighting ? fight : life; if (!s[a.state]) a.fighting ? back() : next(); const f = (a.fighting ? fight : life)[a.state]; if (f !== fight.stuck && f !== fight.done) a.k = 0; if (f !== fight.charge) a.shut = 0; f?.(dt); if (!a.fighting) notice(dt); if (a.state === 'flying') return;
    F.bodies(a); const flat = a.down || a.state === 'lock' || a.state === 'over' || a.state === 'timber'; if (!flat) { K.hooves(a, dt, heavy); elbow(G, a, 0.35); } show(G, a, dt); if (a.state === 'lie' || a.state === 'stay') W.rise(0); else if (a.state === 'rise') W.rise(a.up); smoke(dt);
  };
  /** Crispy has been on fire for some time. */
  let puffT = 0; function smoke(dt) { if (!habit.smokes || a.far > 130 || (puffT -= dt) > 0) return; puffT = 0.16; G.fx.burst({ x: a.pos.x + fwdX(a.yaw) * 0.6, y: a.pos.y + 2.05 * a.scale, z: a.pos.z + fwdZ(a.yaw) * 0.6, n: 1, kind: 'smoke', color: [0.2, 0.19, 0.18], size: 0.2, grow: 1, speed: 0.15, up: 1.1, life: 2.6, alpha: 0.32, gravity: 0.35 }); }
  next(); a.t = R().range(0, a.dur * 0.8); return a;
}
