// The referee of a bull fight: who is in it, what a blow costs, what you get to see, and how it ends. In ai/moose: rival.js moves the other bull,
// clash.js runs the pushing, gaze.js holds your eyes on him, blows.js makes it hurt. One fight at a time.
//   phases: stare -> fight <-> lock -> done (he has no points left) -> won | lost
// Both of you have points of antler to lose. He comes in a straight line, you step aside, he gets stuck, you hit him. Or you hold your ground, and it is antler
// against antler. Once he has none left he is yours to send home. If you run out first, you are the one who flies.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, smooth, wrapPi } from '../core/math.js';
import { BULL } from '../ai/moose/lines.js';
import { bearing, dist, heading } from '../ai/moose/body.js';
import { REACH } from '../ai/moose/rival.js';
import { createGaze } from '../ai/moose/gaze.js';
import { createClash, against } from '../ai/moose/clash.js';
import { BLOWS, blow as deal } from '../ai/moose/blows.js';

const CLOSE = 24, FULL = 0.9;                                                          // m at which it starts; how full the ring has to be to count twice
const TIRED = 5;                                                                             // so many times you can hold your ground in one fight
const HOP = 0.28, AGAIN = 0.45, HAIR = 0.15;                                           // a step aside, the next one, and what counts as a close shave, s
/** How often you have to get something right before the sign for it stays away. */
const TEACH = { ready: 3, dodge: 8, open: 4, heave: 4, throw: 3 }, LESSON = { ready: 'ready', dodge: 'dodge', open: 'open', lean: 'heave', gasp: 'heave', finish: 'throw' };
const HEAD = new THREE.Vector3();
const PATH = { r: 0.9, skip: (it) => it.soft || (it.kind === 'tree' && it.r < 0.135) }, SIDE = { r: 0.6, skip: (it) => it.soft || (it.kind === 'tree' && it.r < 0.1) };

export function create(G, K) {
  const P = G.player, E = G.events, gaze = createGaze(G), learned = () => (G.save.data.seen.bulls ??= {});
  const you = { max: 3, left: 3 }, them = { max: 3, left: 3, size: 1, points: 6, seed: 1 };
  /** What the picture shows. card: his name. show: both racks. cue: ready dodge open lean gasp finish again, or null when you no longer need telling. */
  const hud = { phase: '', name: '', title: '', card: false, show: false, level: 1, you, them, cue: null, ring: 0, again: 0, dark: 0, blink: 0, face: false };
  /** Holds the rest of the valley off for as long as this lasts. You can still move: see player.js for what `soft` changes. near: how willingly your legs go toward him. */
  const hold = { type: 'fight', soft: true, immune: true, near: 1, run: false, fires: () => (F.cue === 'finish' ? full > 3 : full > 0.9), keeps };
  const F = { phase: null, rival: null, t: 0, no: 0, wins: 0, cool: 0, wait: 0, dread: 0, cue: null, gaze, hud };
  /** The press that says yes, or again, is not a charge as well.
   *  You let go between your step aside and his nose in the ground: the ring stays as it is and goes off by itself the moment he is open. If he comes again instead, it runs out. */
  function keeps() {
    const a = F.rival; if (!a || F.phase !== 'fight') return false; if (G.real - greet < 0.45) { P.winding = false; P.windup = 0; return true; } if (a.state === 'wheel' || a.state === 'back') { if (!kept) return false; kept = P.winding = false; P.windup = 0; return true; }
    return (kept = (a.dodged || a.passed) && (a.state === 'charge' || a.state === 'pass' || a.state === 'stroll'));
  }
  const clash = (F.clash = createClash(G, K, gaze, () => { if (F.phase) P.locked = hold; }));
  let tally = {}, relapse = null, slide = null, hopT = -9, hopped = -9, full = 0, stop = null, sure = false, pending = null, last = 0, spoke = -9, touched = -9, away = 0, gone = 0, lost = null, rec = null, wrap = 0, blocked = 0, kept = false, want = null, greet = -9, errand = -9, bodies = new WeakSet();

  // ---------- small things ----------
  const enter = (p) => { F.phase = p; F.t = 0; hud.phase = p; hud.cue = F.cue = null; };
  const did = (k) => { const s = learned(); s[k] = (s[k] || 0) + 1; if (relapse === k) relapse = null; };
  const teach = (k) => (learned()[k] || 0) < TEACH[k] || relapse === k;
  const beaten = () => Math.max(F.wins, (G.run?.owned?.length || 1) - 1);
  /** Later in this fight. Not in the next one. */
  const later = (t, fn) => { const no = F.no; K.later(t, fn, { get removed() { return F.no !== no || !F.phase; } }); };
  const blow = (name, o) => { touched = G.real; const seen = (tally.blows ??= {}); deal(G, gaze, name, { again: !!seen[name], ...o }); seen[name] = true; };
  /** Four words, now and then, and never into a blow. */
  const say = (a, lines, delay = 0.7, o) => { if (!lines?.length || G.real - spoke < 5) return; spoke = G.real + delay; later(delay, () => { if (F.rival === a) a.talk(lines, { force: true, far: 200, ...o }); }); };
  /** Moves you `m` metres along (x, z) in `secs` real seconds, quick at first. */
  const shift = (x, z, m, secs) => { slide = { x, z, m, secs, t: 0 }; };
  const between = (a) => ({ x: (P.pos.x + a.pos.x) / 2, z: (P.pos.z + a.pos.z) / 2, y: P.pos.y + 1.6 });
  F.left = () => them.left;

  // ---------- how it starts ----------
  /** Does he start something with a bull like you? */
  F.dares = (a) => a.habit.rung <= beaten() + 1;
  /** Is this a moment for a fight at all? loud = you asked for it. */
  F.free = (a, loud = false) => {
    if (F.phase || P.locked || !P.alive || (!P.antlers.left && !P.antlers.right) || a.gone || a.down || G.time < F.cool || G.court?.cow || G.director?.hold || P.charging || P.swim > 0.3 || P.stun > 0) return false; const d = G.director?.day; if (d?.over || (d?.len && d.t / d.len > 0.93)) return false;
    if (P.hp < P.maxHp * 0.35 || G.time - P.lastHurt < 5 || G.combat.launches.some((r) => !r.done && r.t < 9)) return false;
    for (const h of G.actors) if (h.alive && !h.launchedAt && (h.kind === 'wolf' || h.kind === 'bear' || (h.kind === 'hunter' && h.aiming > 0)) && dist(h, P) < 60) return false; return loud || !a.quiet;
  };
  /** Both racks come up: from here on it counts. */
  const racks = (again) => { if (hud.show && !again) return; hud.show = true; E.emit('fight:racks', { rival: F.rival, again: !!again }); };
  function begin(a, p) {
    F.no++; F.rival = a; tally = { hairs: 0, lost: 0, runs: 0, opens: 0, hits: 0, taps: 0, caught: false }; relapse = slide = stop = pending = lost = rec = null; clash.count = 0; clash.tricked = kept = sure = false; want = null; away = gone = full = wrap = blocked = 0; const b = beaten(), r = a.rival;
    you.max = you.left = 3 + (b >= 2 ? 1 : 0) + (b >= 5 ? 1 : 0); them.max = a.habit.tines; them.left = Math.max(a.habit.least, them.max - a.losses); Object.assign(them, { size: r.size, points: r.points, seed: a.rack.seed }); Object.assign(hud, { name: a.name, title: a.title || '', level: r.level || 1, card: false, show: p !== 'stare', ring: 0, again: 0, dark: 0, blink: 0 });
    G.hud.fight = hud; hold.near = 1; hold.run = p === 'stare'; if (!P.locked) P.locked = hold; enter(p);
  }
  /** He has seen you. Nobody is fighting yet: you look at each other. Any button starts it, walking off ends it. */
  F.challenge = (a, loud = false) => {
    if (!F.free(a, loud)) return false; begin(a, 'stare'); a.start('meet', 9); a.side = Math.sign(wrapPi(a.yaw - heading(a, P))) || 1; F.d0 = dist(a, P); F.called = 0; gaze.see(a, 'meet', { again: true }); did('met'); E.emit('fight:challenge', { rival: a, again: a.met }); return true;
  };
  function accept(how) { const a = F.rival; if (F.phase !== 'stare') return; a.met = true; hud.card = hold.run = false; racks(); enter('fight'); E.emit('fight:start', { rival: a, how }); a.start('face', 0.05); F.wait = 0; }
  function stare(a, d) {
    const quick = a.met, T = F.t, off = bearing(P, a); hud.card = T > (quick ? 0.1 : 0.4) && T < (quick ? 0.8 : 2.4); if (T > (quick ? 0.6 : 2.3)) racks(); away = off > 1.05 ? away + G.dt : 0; if (d > Math.max(F.d0 + 6, 15) || away > 0.8) return leave();
    if (!F.called && (T > 3.2 || (d < 13 && T > (quick ? 0.3 : 1.2)))) { F.called = T; a.set(quick ? 'take' : 'bellow', 30); } if (F.called && T > F.called + (quick ? 0.7 : 1.7)) accept('stare');
  }
  /** You walked off, before it or in the middle of it. Nobody minds. He says something. */
  function leave() { const a = F.rival, mid = F.phase !== 'stare'; a.talk(mid ? BULL.flee : BULL.insult, { force: true, far: 120 }); if (mid) E.emit('fight:lose', { rival: a, fled: true }); over(); a.calm = G.time + 60; a.stop(); }
  function over() { clash.stop(); if (P.locked === hold || P.locked === lost) P.locked = null; P.thrown = false; const a = F.rival; F.rival = F.phase = F.cue = null; F.cool = G.time + 3; F.dread = 0; hud.face = false; G.hud.fight = null; slide = stop = pending = lost = rec = null; gaze.free(); if (a) E.emit('fight:over', { rival: a }); return a; }

  // ---------- what he asks while he moves ----------
  /** You are on your feet and looking his way: he may begin. */
  F.ready = (a) => F.phase === 'fight' && F.rival === a && P.locked === hold && G.time >= F.wait && P.stun <= 0 && P.grounded && P.swim < 0.3 && bearing(P, a) < Math.min(1.05, 0.85 * Math.atan(Math.tan((G.camera.fov * Math.PI) / 360) * G.camera.aspect));
  /** Seconds before he reaches you in which he no longer steers. A bull who stands there with a full ring is easier to aim at. Somebody who has beaten you a few times gets careless. */
  F.window = (a) => (a.habit.window + 0.07 * Math.min(3, a.losses || 0)) * (a.habit.rung > 2 && P.windup >= FULL ? 0.85 : 1) + (G.input.device === 'touch' ? 0.1 : 0);
  /** How long he stays open. The first time in your life he waits for you. */
  F.patience = (a, secs) => (learned().open ? secs : Math.max(secs, 8));
  /** He is on his way. */
  F.off = (a) => { tally.runs++; stop = { t: 0, said: 0, first: !learned().dodge, slow: (learned().dodge || 0) === 1 }; gaze.see(a, 'run', { again: true }); };
  /** Do his antlers touch you? A press that comes a blink too late still counts: people are not clocks. */
  F.reach = (a, dt) => {
    if (a.dodged || P.locked !== hold || Math.abs(P.pos.y - a.pos.y) > 2.4) return false; if (!a.touch) { const fx = fwdX(a.yaw), fz = fwdZ(a.yaw), W = 1.02 + 0.25 * (a.rival.size || 1); let hit = false; for (let b = 0; b < 1.8 && !hit; b += 0.85) { const x = P.pos.x - fwdX(P.yaw) * b - a.pos.x, z = P.pos.z - fwdZ(P.yaw) * b - a.pos.z, s = x * fx + z * fz; hit = s > 0 && s < REACH * a.scale && Math.abs(x * -fz + z * fx) < W; } if (!hit) return false; if (P.charging) return true; G.hitstop(G.input.device === 'touch' ? 100 : 70); }
    a.touch += dt / Math.max(0.02, G.rate || 1); return a.touch > (G.input.device === 'touch' ? 0.1 : 0.05);
  };
  /** He got to you. Whoever holds the button, charges or walks at him meets him head on. Anybody else is run over, and so is whoever has just jumped too early: that needs four hooves on the ground. */
  F.contact = (a) => { if (a !== F.rival || F.phase !== 'fight') return a.back(); if (P.charging || (!a.hopped && (P.windup >= 0.15 || G.input.move.y > 0.3))) antlers(a); else hurt(a, a.hopped ? 'early' : 'still'); };
  /** He went past. */
  F.passed = (a) => { if (a.passed) return; a.passed = true; const w = tally.waited || 0; if (a.dodged || a.sworn) { if (a.dodged) did('dodge'); if (a.hair && !w) tally.hairs++; if (a.sworn) E.emit('fight:dodge', { rival: a, hair: a.hair && !w, secs: a.spare || 0 }); } };
  F.opened = (a) => { tally.opens++; full = 0; if (P.windup >= 0.5) did('ready'); E.emit('fight:open', { rival: a }); };
  /** Lars, one side after the other. Nobody touched him. -> is that the end of him? */
  F.even = (a) => { if (F.rival !== a || them.left < 2) return false; them.left--; const p = between(a); K.chips(a.pos.x, a.pos.y + 2 * a.scale, a.pos.z, 8); E.emit('fight:hit', { rival: a, n: 1, left: them.left, self: true, ...p }); a.talk(a.habit.says.even, { force: true }); return false; };

  // ---------- a step aside ----------
  /** Space, A, the hoof. Whether it works is decided by when you press, not by where you end up. You get one per run: whoever jumps too early watches him correct his course.
   *  A press while you are still in the air from the last one is kept for a moment. -> true if this key press is spoken for */
  F.hop = (mx, again = false) => {
    const a = F.rival; if (!a || F.phase === 'won' || F.phase === 'lost' || F.phase === 'stare') return !!a && F.phase !== 'stare'; const coming = (a.state === 'charge' || a.state === 'stroll') && !a.passed && !a.fake, counts = coming && !a.dodged && !a.hopped && (a.sworn || a.eta < F.window(a) + 0.1);
    if (F.phase !== 'fight' || P.swim > 0.3 || P.stun > 0 || (coming && a.hopped) || (!counts && (!P.grounded || P.charging))) return true; if (G.real - hopT < (counts ? HOP : AGAIN)) { if (!again) want = { mx, t: G.real }; return true; } hopT = G.real; want = null; if (P.charging) P.endCharge('cancel');
    // across his line, not across your view: the way your thumb points, or else the way with more room
    const px = -fwdZ(a.yaw), pz = fwdX(a.yaw), right = px * -fwdZ(P.yaw) + pz * fwdX(P.yaw) > 0 ? 1 : -1, L = 2.4 + 0.3 * Math.max(0, a.rival.size - 0.6), rx = P.pos.x - a.pos.x, rz = P.pos.z - a.pos.z, here = coming ? rx * px + rz * pz : 0, A = room(px, pz, L), B = room(-px, -pz, L);
    let s = Math.abs(mx) > 0.3 ? Math.sign(mx) * right : 0; if (s && (s > 0 ? A : B) < 1.6) s = 0; if (!s) s = Math.abs(A - B) > 0.8 ? (A > B ? 1 : -1) : Math.abs(here) > 0.25 ? Math.sign(here) : G.rng.sign();
    shift(px * s, pz * s, Math.max(1.2, Math.min(L, (s > 0 ? A : B) - 0.3)), HOP); P.vy = 2; P.grounded = false; gaze.jolt({ roll: -0.015 * s * right, secs: 0.4 }); a.passSide = s * right; E.emit('fight:hop', { side: s * right, counts });
    if (counts) { a.dodged = true; a.spare = a.eta; a.hair = a.eta < HAIR; tally.waited = stop?.t || 0; } else if (coming) a.hopped = true; return true;
  };
  /** Free metres that way, dry and not down a hole. */
  function room(x, z, L) { const T = G.terrain, hit = G.colliders.raycast(P.pos.x, P.pos.y + 1, P.pos.z, x, 0, z, L + 1.2, SIDE); let d = hit ? Math.max(0, hit.t - 0.6) : L + 1.2; if (T.waterDepthAt(P.pos.x + x * L, P.pos.z + z * L) > 1.2) d = Math.min(d, 0.8); if (Math.abs(T.heightAt(P.pos.x + x * L, P.pos.z + z * L) - P.pos.y) > 2) d = Math.min(d, 1); return d; }

  // ---------- antler to antler ----------
  function antlers(a) {
    if (clash.count >= TIRED && !a.habit.patient) return hurt(a, 'push');                         // your legs have had enough of this
    const w = P.charging ? Math.max(0.5, P.ring || 0) : P.windup, first = clash.count === 0, h = a.habit, p = between(a); enter('lock'); slide = null; a.dodged = a.passed = true; K.chips(p.x, p.y, p.z, first ? 26 : 14); K.dust(p.x, p.z, 16, 1, 2.8); K.steam(a, 9, 1.5);
    clash.start(a, { r: against(P.mass, a.rival.mass) * (h.patient ? 1 : 0.85 ** clash.count), drive: h.lean, period: h.breath, edge: w >= 0.15 ? -0.1 + 0.25 * w : -0.15, onEnd: parted }); blow(first ? 'clash' : 'again', { again: false }); gaze.see(a, 'clash'); E.emit('fight:clash', { rival: a, strength: first ? 1 : 0.8, first, ...p });
  }
  function parted(v) {
    const a = F.rival; if (!a || F.phase !== 'lock') return; enter('fight'); F.wait = G.time + 0.5; const h = heading(P, a), x = fwdX(h), z = fwdZ(h); E.emit('fight:push', { rival: a, v });
    if (v === 1) { did('heave'); strike(a, 1, { dirX: x, dirZ: z }, 'won'); } else if (v === -1) hurt(a, 'push'); else { const s = G.input.move.x < -0.3 ? -1 : G.input.move.x > 0.3 ? 1 : G.rng.sign(); shift(-z * s - x * 0.4, x * s - z * 0.4, 2.6, HOP); a.passSide = s; hopT = G.real; E.emit('fight:hop', { side: s, counts: v === 2 }); if (v === 2) { did('dodge'); a.trip(1.6); } else a.back(); }
  }

  // ---------- blows ----------
  /** Whatever lands on him arrives here, by way of combat.js. */
  F.hit = (a, h) => {
    const mine = h.by === P, out = { launch: false, staged: true }, nudge = (v) => { a.kx += h.dirX * v; a.kz += h.dirZ * v; K.dust(a.pos.x, a.pos.z, 5); };
    if (a.down || ['flee', 'exit', 'stay', 'rise', 'lie'].includes(a.state)) { nudge(1.5); return { launch: false }; }
    if (!F.phase) {                                                                          // nobody was fighting. Somebody is now
      if (h.kind === 'body') a.talk(BULL.bodyHit, { force: true }); if (!mine || h.kind !== 'charge' || P.locked || !P.alive || a.gone) { nudge(2); return { launch: false }; }
      begin(a, 'fight'); racks(true); a.start('back', 3); a.quiet = false; a.met = true; E.emit('fight:challenge', { rival: a, again: true }); E.emit('fight:start', { rival: a, how: 'ambush' }); tally.caught = true; say(a, BULL.ambush, 0.9); strike(a, 1, h); return out;
    }
    if (a !== F.rival) { nudge(2); return out; } if (F.phase === 'stare') accept('charge'); if (F.phase === 'done') return h.kind === 'charge' && mine ? send(a, h) : (nudge(1), out);
    if (F.phase !== 'fight') return out; if (h.kind === 'body') { say(a, BULL.bodyHit, 0.6); strike(a, 1, h); return out; } if (h.kind !== 'charge' || !mine) { E.emit('fight:tap', { rival: a, ...between(a) }); return out; }
    const big = (P.ring || 0) >= FULL, late = sure || a.open(); sure = false;
    if (late) { if (a.habit.slippery && !big && (a.slips = (a.slips || 0) + 1) % 3) { blow('tap'); P.endCharge('hit'); tally.taps++; E.emit('fight:slip', { rival: a, ...between(a) }); say(a, a.habit.says.slips, 0.5); return out; } if (!big) tally.taps++; did('open'); const vain = a.state === 'primp'; if (vain) { a.angry = true; say(a, a.habit.says.angry, 0.6); } strike(a, big && !vain ? 2 : 1, h); return out; }
    if (a.state === 'paw' && !tally.caught && a.t < a.dur * 0.6) { tally.caught = true; strike(a, 1, h); return out; }                  // on three legs
    if (a.state === 'struck' || a.state === 'stone') { blow('tap'); P.endCharge('hit'); nudge(3); return out; } if (bearing(a, P) > 1.2) { blow('tap'); P.endCharge('hit'); nudge(3); E.emit('fight:tap', { rival: a, ...between(a) }); return out; } antlers(a); return out;                // his behind is not his forehead
  };
  /** He loses n points of antler. */
  function strike(a, n, h, name) {
    n = Math.min(n, them.left); them.left -= n; tally.hits++; const end = them.left <= 0, p = between(a); P.endCharge('hit'); P.vel.multiplyScalar(0.12); K.chips(p.x, p.y, p.z, 8 + 7 * n); K.dust(a.pos.x, a.pos.z, 14, 0.9, 2.2); F.wait = G.time + 0.5; a.dodged = a.passed = true;
    blow(end ? 'last' : name || (n > 1 ? 'double' : 'hit')); E.emit('fight:hit', { rival: a, n, left: them.left, late: !!a.habit.slow && !end, ...p }); if (end) return finish(a); if (a.habit.slow) { pending = h; return a.set('stone', a.habit.slow); } topple(a, h);
  }
  /** Down he sits. */
  function topple(a, { dirX, dirZ }) { a.kx = (dirX * 19) / a.heavy; a.kz = (dirZ * 19) / a.heavy; a.speed = 0; a.leg = 0; a.set('struck', 2); if (!a.angry) say(a, a.habit.says.hit, 0.9); }
  /** Old Ironrack notices. */
  F.arrives = (a) => { const h = pending; pending = null; if (!h || F.rival !== a) return a.back(); E.emit('fight:tines', { rival: a, x: a.pos.x, y: a.pos.y + 1.8, z: a.pos.z }); topple(a, h); };
  /** You lose a point. Health is another matter. */
  function hurt(a, why) {
    you.left--; tally.lost++; tally.why = why; relapse = why === 'push' ? 'heave' : 'dodge'; a.dodged = a.passed = true; P.endCharge('hit'); P.winding = false; P.windup = 0; P.vel.set(0, 0, 0); K.dust(P.pos.x, P.pos.z, 14, 0.9, 2.6); E.emit('fight:gore', { rival: a, left: you.left, why, ...between(a) }); a.speed *= 0.25; a.leg = 0; if (you.left <= 0) return lose(a, why);
    const h = heading(a, P); shift(fwdX(h), fwdZ(h), why === 'push' ? 3 : 5, 0.55); P.stun = 0.85; blow('gore'); gaze.see(a, 'duel'); gaze.lean({ x: 0, y: -0.45, z: 0, pitch: 0, roll: 0 }); later(0.8, () => { if (F.phase === 'fight') gaze.lean({ y: 0 }); }); F.wait = G.time + 1.5; a.back(); if (why === 'early' && (learned().early = (learned().early || 0) + 1) < 4) say(a, BULL.whyEarly, 0.9); else if (tally.lost === 1) say(a, BULL.scored, 0.9);
  }

  // ---------- he has none left ----------
  function finish(a) { enter('done'); full = 0; tally.cut = false; F.dread = 0; P.stun = Math.max(P.stun, 0.55); a.line = lane(a); a.set('done', 99); a.look = null; a.k = 0; gaze.see(a, 'face'); E.emit('fight:done', { rival: a }); }
  /** Of all the ways he could go from here, the one with nothing in it. Steve goes home. */
  function lane(a) {
    const h0 = heading(P, a), T = G.terrain; let best = h0, top = -1e9; for (let i = 0; i < 25; i++) {
      const h = h0 + (i & 1 ? -1 : 1) * Math.ceil(i / 2) * 0.06, x = fwdX(h), z = fwdZ(h), hit = G.colliders.raycast(P.pos.x, P.pos.y + 2, P.pos.z, x, 0.06, z, 30, PATH), fx = P.pos.x + x * 18, fz = P.pos.z + z * 18; let q = (hit ? hit.t : 30) - 5 * Math.abs(h - h0) - 2 * Math.max(0, T.heightAt(fx, fz) - P.pos.y - 1); if (Math.hypot(fx, fz) > 430) q -= 12; if (a.habit.slippery) for (const m of [8, 12, 16]) if (T.waterDepthAt(P.pos.x + x * m, P.pos.z + z * m) > 0.8) q += 14; if (q > top) { top = q; best = h; }
    } return best;
  }
  /** The left one goes first. It takes its time. */
  F.sheds = (a) => { if (F.rival !== a) return; a.model.setAntlers?.({ ...a.rack, left: false }); const s = 0.5 * a.scale; E.emit('fight:antler', { rival: a, x: a.pos.x - fwdZ(a.yaw) * s, y: a.pos.y + 2 * a.scale, z: a.pos.z + fwdX(a.yaw) * s }); K.chips(a.pos.x, a.pos.y + 2 * a.scale, a.pos.z, 10); };
  /** Everything you have. combat.js does the flying. */
  function send(a, h) {
    const s = learned(), big = (P.ring || 0) >= FULL || !s.throw, extra = Math.min(0.25, 0.05 * tally.hairs + (tally.lost ? 0 : 0.1)); h.power = big ? 1 : 0.6; a.massK = a.habit.fly / (1 + extra) ** 2; a.launchable = true; tally.flown = true; const p = between(a); K.chips(p.x, p.y, p.z, 26); K.dust(a.pos.x, a.pos.z, 24, 1.3, 3.6); return { staged: true };
  }
  E.on('launch:start', (r) => { const a = r.actor; if (a !== F.rival || F.phase !== 'done') return; r.staged = true; rec = r; if (a.habit.sits) { const v = r.body.vel, l = Math.hypot(v.x, v.z) || 1; r.body.setVelocity((v.x / l) * 2.3, 4.6, (v.z / l) * 2.3); } enter('won'); F.dread = 0; P.endCharge('hit'); P.vel.multiplyScalar(0.1); blow('throw'); gaze.see(a, 'flight', { body: r.body }); E.emit('fight:throw', { rival: a, rec: r, x: r.x, y: r.y + 1, z: r.z }); });
  E.on('launch:land', (r) => { if (r === rec) { E.emit('fight:land', { rival: r.actor, rec: r }); pay(r); epitaph(r.actor, 1.6); } });
  E.on('launch:end', (r) => { if (r === rec) { pay(r); gaze.see(r.actor, 'body'); } });
  /** He finishes his sentence lying down. If nobody interrupted it, he says the whole thing there. */
  const epitaph = (a, t) => later(t, () => { spoke = G.real; const [from, to] = a.habit.cut; a.talk([tally.cut || !from ? to : from.replace(/-$/, ' ') + to.replace(/^\.+/, '')], { force: true, last: true, far: 300 }); });
  /** The valley hears about it. */
  function pay(r) { if (tally.paid) return; tally.paid = true; const a = F.rival; F.wins++; did('throw'); a.launchable = false; E.emit('fight:win', { rival: a, rec: r, metres: r?.dist ?? 0.4 }); }
  /** Nobody came, so he fell over. That counts. */
  F.fell = (a) => { if (F.rival !== a) return; enter('won'); gaze.see(a, 'body'); E.emit('fight:land', { rival: a, rec: null }); pay(null); epitaph(a, 1); };
  function done(a) {
    const s = learned(); if (P.winding) F.dread = Math.max(0.001, P.windup); else if (!P.charging) F.dread = 0; if (P.windup >= 0.3 && !tally.cut) { tally.cut = true; if (a.habit.cut[0]) a.talk([a.habit.cut[0]], { force: true, last: true, far: 200 }); }
    if (F.t > 0.95 && (P.winding || P.charging)) gaze.see(a, 'duel'); if (F.t > 7 && s.throw && a.state === 'done' && !P.winding && !P.charging && P.stun <= 0) { a.set('timber', 4); gaze.see(a, 'body'); }
  }
  function won(a, dt) { if (F.t > 14 || (rec ? rec.done : F.t > 1)) wrap += dt; if (wrap > 3) { over(); G.flow?.saveRun?.(); } void a; }

  // ---------- you have none left ----------
  /** In your first few defeats he tells you what went wrong. After that he is only rude. */
  const reason = (why) => ((learned().lost || 0) > 3 ? null : why === 'push' ? BULL.whyPush : why === 'early' ? BULL.whyEarly : tally.opens > tally.hits + 1 ? BULL.whyOpen : tally.taps > 2 ? BULL.whyTaps : BULL.whyStill);
  function lose(a, why) {
    enter('lost'); did('lost'); const h = heading(P, a), bx = -fwdX(h), bz = -fwdZ(h), hit = G.colliders.raycast(P.pos.x, P.pos.y + 1, P.pos.z, bx, 0, bz, 11, SIDE), far = Math.max(2, Math.min(hit ? hit.t - 0.8 : 11, 7 + a.habit.speed * 0.25 + G.rng.range(0, 1))), x0 = P.pos.x, z0 = P.pos.z, y0 = P.pos.y, sits = !!a.habit.sits, lines = reason(why) || a.habit.over;
    a.losses++; a.quiet = true; a.set('take', 30); a.speed = 0; slide = null; P.thrown = true; P.stun = 0; P.yaw = h; blow('thrown'); gaze.free(); P.hp = Math.max(Math.min(P.hp, P.maxHp * 0.35), P.hp - 15); P.lastHurt = G.time; let t = 0, down = false, face = 0, eyes = 0, pressed = false; K.dust(x0, z0, 22, 1.2, 3.2); E.emit('fight:thrown', { rival: a });
    const floor = () => Math.max(G.terrain.heightAt(P.pos.x, P.pos.z), G.terrain.waterHeightAt(P.pos.x, P.pos.z) - 0.5);
    const L = (lost = P.locked = { type: 'thrown', input: true, look: true, move: true, immune: true,
      camera(cam) { cam.position.y += (Math.max(floor() + 0.75, P.pos.y + 0.75) - cam.position.y) * eyes; },
      update(dt) {
        const real = dt / Math.max(0.02, G.rate || 1); t += real; const k = clamp((t - 0.06) / 0.94), e = 1 - (1 - k) ** 1.5; P.vel.set(0, 0, 0); P.vy = 0;
        if (t < 1.15) { P.pos.x = x0 + bx * far * e; P.pos.z = z0 + bz * far * e; P.pos.y = Math.max(floor(), y0 + (floor() - y0) * k + 2.1 * Math.sin(Math.PI * k)); P.pitch = 1.31 * smooth(0.08, 0.8, t); eyes = smooth(0.15, 0.9, t); }
        if (k >= 1 && !down) { down = true; K.dust(P.pos.x, P.pos.z, 26, 1.3, 2.6); G.shake(0.3, 0.2); G.veg.press?.(P.pos.x, P.pos.z, 1.8, 60); E.emit('fight:floor', { rival: a, metres: far }); E.emit('fight:lose', { rival: a, metres: far }); }
        if (t > 1.25 && !face) { face = 1; hud.face = true; a.set('over', 30); a.speed = 0; }
        if (face === 1) {                                                                    // he walks up from where he threw you, and there is his face
          const u = smooth(1.3, 2.05, t) * (1 - smooth(sits ? 9 : 4.6, sits ? 10 : 5.4, t)), off = (5.2 - 3 * u) * a.scale; a.pos.x = P.pos.x - bx * off; a.pos.z = P.pos.z - bz * off; a.yaw = wrapPi(h + Math.PI); a.nod = -0.2 - 0.55 * u;
          a.model.headWorld(HEAD); const up = Math.atan2(HEAD.y - P.eye.y, Math.max(0.35, Math.hypot(HEAD.x - P.eye.x, HEAD.z - P.eye.z))); P.pitch = 1.31 + (clamp(up, 0.25, 1.25) - 1.31) * smooth(1.45, 2.2, t);
        }
        if (face === 1 && !sits) { if (t > 2.3 && !L.said) { L.said = true; a.talk(lines, { force: true, last: true, far: 200 }); } }
        if (sits) { L.dark = smooth(1.95, 2.25, t) * (1 - smooth(4.9, 5.3, t)); if (t > 2.2 && !L.sat) { L.sat = true; G.shake(0.35, 0.2); E.emit('fight:sat', { rival: a }); } if (t > 3.9 && !L.said) { L.said = true; a.talk(a.habit.over, { force: true, last: true, far: 200 }); } }
        if (t < 1.7) pressed = false; else if (pressed || t > 6) rise(pressed === 'attack' || G.input.down('attack'));
      } });
    L.press = (what) => { pressed = what; };
  }
  /** On your feet again, facing him. */
  function rise(now) { const a = F.rival; hud.face = false; P.thrown = false; P.locked = hold; lost = null; P.pos.y = G.terrain.heightAt(P.pos.x, P.pos.z); P.grounded = true; P.pitch = 0.1; a.nod = 0; P.yaw = heading(P, a); gaze.see(a, 'duel', { again: true }); F.t = 0; hud.again = 8; E.emit('fight:up', { rival: a }); if (now) rematch(); else a.set('back', 3.4); }
  /** Again. All yours are back, he is one short for every time he has beaten you today. */
  function rematch() { const a = F.rival; begin(a, 'fight'); racks(true); a.start('back', 3.4); F.wait = G.time + 0.6; E.emit('fight:start', { rival: a, how: 'again' }); gaze.see(a, 'duel'); }
  function beatenBy(a, dt) { if (lost) return; F.cue = hud.cue = 'again'; hud.again = 8 - F.t; if (a.state === 'face' || a.state === 'paw') a.set('gloat', 9); if (F.t > 8 || P.speed > 3.2) { over(); a.calm = G.time + 60; a.stop('gloat', 3); } void dt; }

  // ---------- buttons ----------
  E.on('input:attack', () => { if (G.state !== 'play') return; if (F.phase === 'stare' && F.t > 0.35) { greet = G.real; accept('press'); } else if (F.phase === 'lost') { greet = G.real; lost ? lost.press('attack') : rematch(); } });
  E.on('input:jump', () => { if (F.phase === 'lost') lost?.press('jump'); });
  E.on('player:bellow', () => { if (F.phase === 'stare') accept('bellow'); });
  E.on('player:charge:start', () => { const a = F.rival; sure = !!a && F.phase === 'fight' && a.open(); });

  // ---------- interruptions ----------
  /** Men thrown at him count too. */
  F.bodies = (a) => {
    if (a.far > 60 || a.down) return; for (const r of G.combat.launches) { if (r.done || r.actor === a || r.t < 0.08 || !(r.body?.speed > 5) || bodies.has(r)) continue; const b = r.body.com; if (Math.abs(b.y - a.pos.y - 1.2) > 1.5 || Math.hypot(b.x - a.pos.x, b.z - a.pos.z) > 1.35 * a.scale) continue; bodies.add(r); const v = r.body.vel, l = Math.hypot(v.x, v.z) || 1; G.combat.hit(a, { kind: 'body', power: 0.5, dirX: v.x / l, dirZ: v.z / l, by: r.by }); r.body.push(-v.x * 0.7, 1.5, -v.z * 0.7); }
  };
  E.on('hunter:shoot', ({ hunter: h }) => {
    const a = F.rival, day = G.director?.day; if (!a || F.phase !== 'fight' || !['back', 'face'].includes(a.state) || F.truce === (day || G) || !h?.alive || h.perched || h.vehicle || !h.launchable || dist(h, P) > 48 || Math.abs(h.pos.y - a.pos.y) > 6) return;
    F.truce = day || G; a.target = h; a.talk(BULL.interrupt, { force: true, last: true, far: 200 }); a.set('punish', 9); E.emit('fight:truce', { rival: a, hunter: h });
  });
  /** He comes back from wherever that took him, and until he is back nobody has walked out on anybody. */
  F.resume = (hit) => { const a = F.rival; if (!a) return; a.target = null; errand = G.time + 7; if (hit) later(1.5, () => a.talk(BULL.resume, { force: true, far: 200 })); a.back(); };

  // ---------- every step ----------
  /** How far round you he is on his way past: 0 = still ahead, pi = behind. */
  const round = (a) => { const d = dist(a, P) || 1; return Math.acos(clamp(-((a.pos.x - P.pos.x) * fwdX(a.yaw) + (a.pos.z - P.pos.z) * fwdZ(a.yaw)) / d, -1, 1)); };
  function fighting(a, d, dt, real) {
    const s = a.state, run = (s === 'charge' || s === 'stroll') && !a.fake, along = run ? (P.pos.x - a.pos.x) * fwdX(a.yaw) + (P.pos.z - a.pos.z) * fwdZ(a.yaw) : 0, open = a.open(); hold.near = open ? 1 : 0.44;
    // eyes, time
    const past = (a.dodged || a.passed) && (run || s === 'pass' || (s === 'stuck' && a.speed > 0.05) || (s === 'wheel' && a.speed > 4)), way = past ? round(a) : 0;
    if (run && !a.dodged && !a.brakes && stop && a.sworn && !P.charging && P.windup < 0.15 && G.input.move.y <= 0.3 && P.grounded) {
      if (stop.first && a.eta < 0.36) {                                                     // the first run of your life waits for you
        G.tempo(0.03); gaze.see(a, 'wait'); const t = (stop.t += real); a.peek = smooth(1.2, 1.4, t) * (1 - smooth(2.6, 2.75, t)); a.glance = smooth(1.55, 1.65, t) - 2 * smooth(1.95, 2.1, t); if (t > 3 && !stop.said) { stop.said = 1; a.talk(BULL.hint[G.input.device] || BULL.hint.mouse, { force: true, last: true }); } if (t > 8) { a.speed = 0; a.talk(BULL.restart, { force: true, last: true }); a.back(); return; }
      } else if (stop.slow && a.eta < 0.8 && stop.t < 1.2) { stop.t += real; G.tempo(0.3); }
    }
    if (past && (along < 3 || !run)) { if (way < 1.95) { if (gaze.mode !== 'pass') gaze.see(a, 'pass', { side: a.passSide || Math.sign(wrapPi(heading(P, a) - P.yaw)) || 1 }); if (along < 1.5) G.tempo(a.hair || (learned().dodge || 0) < 2 ? 0.3 : 0.5); } else gaze.see(a, 'duel'); }
    else if (!(run && stop?.t && stop.first && !a.dodged)) gaze.see(a, run || a.fake ? 'run' : 'duel');
    gaze.low = s === 'paw' || run || past || (open && d < 5) ? 1 : 0.37;
    // the one sign
    const c = run && a.sworn && !a.dodged && !a.brakes && P.grounded && P.swim < 0.3 && along > 0 && !a.hopped ? 'dodge' : open && !P.charging ? 'open' : s === 'paw' && learned().open && !P.charging && !G.input.down('attack') && P.stun <= 0 ? 'ready' : null; F.cue = c; hud.cue = c && teach(LESSON[c]) ? c : null;
    // walking off
    if (open || run || P.winding || P.charging || G.input.move.y > -0.5) gone = 0; else if (s !== 'paw' && s !== 'struck') gone += dt; away = bearing(P, a) > 1.3 && !past && !(s === 'punish' || G.time < errand) ? away + dt : 0; if (gone > 4 || away > 1.2 || d > (s === 'punish' || G.time < errand ? 60 : CLOSE + 2)) return leave();
    blocked = s === 'back' || s === 'wait' || (s === 'face' && !F.ready(a)) ? blocked + dt : 0; if (blocked > 14 && G.time > errand) leave();
  }
  F.update = (dt, all = []) => {
    const a = F.rival, real = dt / Math.max(0.02, G.rate || 1), gap = G.real - last; last = G.real; if (!a) return void visit(all); if (a.removed) return F.clear(); F.t += dt; if (!P.alive) { pay2(); over(); a.talk(BULL.lost, { force: true }); return a.down ? undefined : a.stop('listen'); }
    if (!P.locked) P.locked = hold; else if (F.phase === 'lock' && P.locked.type !== 'lock') { clash.stop(); enter('fight'); a.back(); }
    if (gap > 0.35 && a.state === 'charge' && !a.passed) a.dig(0.6);                                // you were in a menu: he starts again
    if (slide) { const s = slide, f = (t) => 1 - (1 - Math.min(1, t / s.secs)) ** 2.2, m = s.m * (f(s.t + real) - f(s.t)); s.t += real; P.pos.x += s.x * m; P.pos.z += s.z * m; G.colliders.resolve(P.pos, P.radius, { feet: P.pos.y }); if (s.t >= s.secs) slide = null; }
    full = P.windup >= 1 && (a.open() || F.phase === 'done') ? full + real : 0; const d = dist(a, P); if (want) { if (G.real - want.t > 0.4) want = null; else F.hop(want.mx, true); }
    if (F.phase === 'stare') stare(a, d); else if (F.phase === 'fight') fighting(a, d, dt, real); else if (F.phase === 'done') done(a); else if (F.phase === 'won') won(a, dt); else if (F.phase === 'lost') beatenBy(a, dt);
    if (!F.phase) return; if (F.phase === 'stare') gaze.low = 0.37; else if (F.phase === 'done') gaze.low = P.charging ? 1 : 0.5; else if (F.phase === 'lock') gaze.low = 1; else if (F.phase === 'won') gaze.low = 0;
    if (F.phase === 'lock') { F.cue = clash.r < 0.8 ? 'dodge' : clash.gasp && G.input.down('attack') ? 'gasp' : 'lean'; hud.cue = teach('heave') || F.cue === 'dodge' ? F.cue : null; } else if (F.phase === 'done') { F.cue = P.stun <= 0 && !P.charging ? 'finish' : null; hud.cue = F.cue && teach('throw') ? 'finish' : null; }
    hud.ring = F.phase === 'lock' ? clash.load : P.windup; hud.dark = Math.max(gaze.dark, lost?.dark || 0); hud.blink = gaze.blink; gaze.blink = 0;
  };
  /** He was already in the air when the day ended. A win is a win. */
  const pay2 = () => { if (F.phase === 'won') pay(rec); };
  /** Kevin gets lost. Nobody who plays this for the first time should have to look for his first bull. */
  function visit(all) {
    if (learned().met || F.phase || G.time < F.cool) return; const d = G.director?.day; if (!d || d.over || d.t < 150 || (G.family && !G.family.free()) || d.t / d.len > 0.8 || G.director.hold || P.locked) return; F.cool = G.time + 4; const a = all.find((q) => q.habit.rung === 1); if (!a || a.far < 70 || a.fighting || a.down) return; for (const h of G.actors) if (h.kind === 'hunter' && h.alive && !h.launchedAt && dist(h, P) < 60) return;
    const p = G.director.ahead(40, 56, true) || G.director.around(40, 56, 0.2); if (!p) return; a.pos.set(p.x, G.terrain.heightAt(p.x, p.z), p.z); a.yaw = heading(a, P); a.goal.x = P.pos.x; a.goal.z = P.pos.z; a.calm = 0; a.set('seek', 16); a.voice('bellow', { crack: true }); F.cool = G.time + 40;
  }
  F.clear = () => { pay2(); if (F.phase) over(); clash.stop(); F.cool = 0; };
  E.on('day:end', () => pay2());

  /** Whoever charges now, charges at him: how far off the line he is, and how far away. */
  F.prey = (yaw = P.yaw) => { const a = F.rival; if (!a || a.down || !['stare', 'fight', 'done'].includes(F.phase)) return null; const d = dist(a, P), off = wrapPi(heading(P, a) - yaw); return d < 18 && Math.abs(off) < (a.open() ? 0.8 : 0.6) ? { off, d } : null; };

  // ---------- somebody mediocre, for tests ----------
  /** Plays by the signs, as well as `skill` allows. style: what else it is like. */
  const mind = { cue: null, at: 0, due: 0 };
  F.bot = (I, skill = 0.6) => {
    const c = F.cue, style = F.style || 'reader'; I.setMove(0, 0); if (c !== mind.cue) { mind.cue = c; mind.at = G.real; mind.due = 0.62 - 0.4 * skill + G.rng.range(-0.05, 0.1); } const t = G.real - mind.at, down = I.down('attack');
    if (c === 'dodge' && style !== 'pusher') { if (t > mind.due) { I.tap('jump'); mind.at = G.real + 0.5; } return; }
    if (c === 'open' || c === 'finish' || c === 'again') { if (t > mind.due * 0.8 && !down && !P.charging && P.stun <= 0) I.press('attack', 'bot'); else if (down && P.windup >= 0.98 && full > 0.1) I.release('attack', 'bot'); return; }
    if (c === 'gasp') { if (down && t > 0.45 - 0.3 * skill) I.release('attack', 'bot'); return; } if (c === 'lean') { if (!down && t > 0.12) I.press('attack', 'bot'); return; }
    if (style === 'pusher') { if (!down && F.phase === 'fight' && P.stun <= 0) I.press('attack', 'bot'); return; } if (c === 'ready' && skill > 0.7) { if (t > mind.due) I.press('attack', 'bot'); return; } if (down && !(skill > 0.7 && F.phase === 'fight')) I.release('attack', 'bot');
  };
  return F;
}
