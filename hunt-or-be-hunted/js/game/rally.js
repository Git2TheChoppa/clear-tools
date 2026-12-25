// "You dropped this." Whatever you launch is yours, and a cow is polite: she returns it, through the air. You give him back. She insists.
// One rule: he comes down at your nose. Tap, and he goes back to her. Hold the button until he is there, and he goes home.
// In the books he is thrown once: every touch only adds a leg to the same flight, and records count your longest.
import { clamp, damp, fwdX, fwdZ, lerp, wrapPi } from '../core/math.js';
import { RALLY } from '../ai/moose/lines.js';

const HALF = 4.905, NOSE = 2.35, HOOF = 1.35, LATE = 0.15, PULL = 0.11;    // half of g; metres from your eyes to where he meets you; the height she likes them at; how late a tap may be; how fast a tap fetches him in

export function create(G, K) {
  const P = G.player, E = G.events, to = { x: 0, y: 0, z: 0 }, A = {}, B = {};
  /** What the screen shows: cue 'now' | 'hold' | null, how often you gave him back, and how often she wants it. */
  const hud = { cue: null, n: 0, need: 0, name: '', ring: 0 };
  /** leg: 'pass' on his way to you, 'away' on his way to her. eta: seconds until he is there. */
  const R = { rec: null, leg: null, eta: 0, n: 0, cow: null, need: 0, still: 0, swung: null, plan: null };
  let best = 0, saves = new Set(), spoke = 0, asked = false, turn0 = 0, fx = 0, fz = 1;
  /** What this player has learned. backs: given back, home: sent home. */
  const learned = (R.learned = () => (G.save.data.seen.rally ??= { serves: 0, backs: 0, home: 0, drops: 0 }));
  const com = () => R.rec.body.com, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), bags = new Map(), pick = (l) => { let b = bags.get(l); if (!b?.length) bags.set(l, (b = G.rng.shuffle(l.slice()))); return b.pop(); }, man = (lines) => { if (G.real - spoke > 1.1) { spoke = G.real; G.say(R.rec.actor, pick(lines).replace('{name}', R.rec.name), { kind: 'shout' }); } };

  /** Where he should be when it is your turn: just in front of your nose, from wherever he comes. */
  function nose() { const c = com(), dx = c.x - P.eye.x, dz = c.z - P.eye.z, d = Math.hypot(dx, dz) || 1; to.x = P.eye.x + (dx / d) * NOSE; to.y = P.eye.y + 0.1; to.z = P.eye.z + (dz / d) * NOSE; return to; }
  /** And hers: both hind hooves. */
  function hoof(a) { to.x = a.pos.x - fwdX(a.yaw) * 1.7 * a.scale; to.y = a.pos.y + HOOF * a.scale; to.z = a.pos.z - fwdZ(a.yaw) * 1.7 * a.scale; return to; }
  /** Does the arc stay above the hill in between? */
  function clear(c, q, T) { const up = (q.y - c.y) / T + HALF * T; for (let i = 1; i < 12; i++) { const k = i / 12, t = T * k; if (c.y + up * t - HALF * t * t < G.terrain.heightAt(lerp(c.x, q.x, k), lerp(c.z, q.z, k)) + 0.8) return false; } return true; }
  /** 0 = standing in the air, pi = on his head. */
  function tilt(b) { const h = b.point(0, A), p = b.point(2, B); return Math.atan2((h.x - p.x) * fx + (h.z - p.z) * fz, h.y - p.y); }
  /** Throw him so that he is at q after about T seconds, and upside down when he gets there. */
  function lob(q, T, flip = true) {
    const b = R.rec.body, c = b.com; while (T < 3 && !clear(c, q, T)) T += 0.15; const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz) || 1; fx = dx / d; fz = dz / d; let w = 0;
    if (flip && b.kind === 'human') { let u = wrapPi(Math.PI - tilt(b)); if (u < 0) u += Math.PI * 2; if (u < 2) u += Math.PI * 2; w = u / T; }
    b.setVelocity(dx / T, (q.y - c.y) / T + HALF * T, dz / T, w * fz, 0, -w * fx); b.age = 0; b.hold = false; b.ghost = true; R.eta = T; turn0 = tilt(b);
  }
  /** Keep him on course while you walk about, and turn him over in time. */
  function steer(q, dt) {
    const b = R.rec.body, c = b.com, T = Math.max(0.05, R.eta), x = (q.x - c.x) / T - b.vel.x, y = (q.y - c.y) / T + HALF * T - b.vel.y, z = (q.z - c.z) / T - b.vel.z, k = Math.min(1, (26 * dt) / (Math.hypot(x, y, z) || 1)); b.push(x * k, y * k, z * k);
    if (b.kind !== 'human') return; const u = tilt(b), rate = wrapPi(u - turn0) / dt; turn0 = u; if (R.eta < 0.6) { const w = clamp(wrapPi(Math.PI - u) / Math.max(0.12, R.eta) - rate, -40 * dt, 40 * dt); b.turn(w * fz, 0, -w * fx); }
  }
  /** One leg is over. The number keeps what he has flown so far; the books only want your longest. */
  function touch(who) { const r = R.rec, c = com(), leg = flat(c, r); if (r.by === P) best = Math.max(best, leg); r.sum = (r.sum || 0) + leg; r.x = c.x; r.z = c.z; r.t = 0; r.dist = 0; r.landing = null; if (who === P) r.by = P; E.emit('rally:touch', { rec: r, who, n: R.n, leg, x: c.x, y: c.y, z: c.z }); }
  const eyes = () => { if (!P.locked) P.trackBody(R.rec.body); };

  /** A cow has just kicked somebody (js/ai/moose/cow.js). He is yours, so he comes to you. need: how often she wants him back before she is impressed. */
  R.serve = (rec, cow, { need = 0 } = {}) => {
    if (!rec?.body || !P.alive || P.locked || G.fight?.phase) return false; const again = R.rec === rec; if (R.rec && !again) release();
    if (!again) { R.n = best = 0; saves.clear(); R.need = need; asked = false; rec.sum = 0; learned().serves++; Object.assign(hud, { cue: null, n: 0, need, name: rec.name, ring: 0 }); G.hud.rally = hud; }
    R.rec = rec; R.cow = cow; R.leg = 'pass'; R.still = 0; R.swung = null; lob(nose(), clamp(lerp(1.3, 2.15, clamp((flat(com(), P.pos) - 7) / 24)) * 0.945 ** R.n, 0.85, 2.3)); eyes(); E.emit('rally:serve', { rec, cow, again, n: R.n }); if (again && R.n > 1 && G.rng.chance(0.5)) K.later(0.35, () => R.rec === rec && man(RALLY.man)); return true;
  };
  /** She has him again, and she insists. */
  R.receive = (cow) => { if (R.leg !== 'away' || !R.rec || R.cow !== cow) return false; touch(cow); return R.serve(R.rec, cow); };
  /** Seconds until he is at her hooves; null = he is not on his way to her. */
  R.due = (cow) => (R.rec && R.leg === 'away' && R.cow === cow ? R.eta : null);

  /** How early a tap may be. Generous at first, and on glass. */
  const grace = () => Math.max(0.15, 0.32 - 0.02 * R.n) + (G.input.device === 'touch' ? 0.07 : 0);
  /** The button went down. true = that was for him: nobody winds up, nobody charges. */
  R.take = () => { if (R.leg !== 'pass') return false; if (R.swung !== null) return true; if (R.still > 0) { give(0); return true; } if (R.eta > grace()) return false; swing(0); return true; };
  /** Meanwhile a gallop does not turn into a charge. */
  R.busy = () => R.leg === 'pass';
  /** The button came up again before he was there. It was a swing at the air, not a charge. */
  R.keeps = () => { if (R.leg !== 'pass') return false; if (R.eta < grace() + 0.1) swing(P.windup); else { P.swipeT = 0.5; P.swipeSide *= -1; P.recoil(0.02, 0.05 * P.swipeSide); E.emit('player:swipe', { side: P.swipeSide }); } return true; };
  /** Your head is on its way. He is pulled the last few feet, so that they meet. */
  function swing(windup) { R.swung = windup; const T = Math.min(Math.max(R.eta, 0.03), PULL); if (T < R.eta) lob(nose(), T, false); const x = com().x - P.pos.x, z = com().z - P.pos.z, d = Math.hypot(x, z) || 1; if (!P.locked && P.swim < 0.3) { P.vel.x += (x / d) * 2.6; P.vel.z += (z / d) * 2.6; } }

  /** Yours. windup: how long the button had been held. */
  function give(windup) {
    const r = R.rec, b = r.body, L = learned(), home = windup > 0.5 && L.backs > 0; b.hold = false; R.still = 0; R.swung = null; R.n++; hud.n = R.n; hud.cue = null; touch(P); P.winding = false; P.windup = 0; r.kind = 'rally'; r.power = home ? windup : 0.7;
    G.hitstop(home ? 110 : 60); P.addShake(home ? 1 : 0.6, 0.35); P.recoil(home ? 0.15 : 0.09, 0); G.viewmodel?.impact?.(home ? 1 : 0.7); const c = com(); G.fx.hit?.({ x: c.x, y: c.y - 1.2, z: c.z, body: b }); G.progression.addXP(6, R.n > 1 ? `Returned ${R.n} times` : 'Returned'); if (home) return smash(windup);
    L.backs++; const a = R.cow; if (!a || a.removed || !a.expect?.(R)) return drop(true); R.leg = 'away'; lob(hoof(a), Math.max(0.82, 1.5 * 0.945 ** (R.n - 1))); eyes(); if (R.n % 2) K.later(0.3, () => R.rec === r && man(R.n > 5 ? RALLY.manLong : RALLY.man));
  }
  /** The other thing you can do with him. Every return before it was a run-up. */
  function smash(windup) {
    const r = R.rec, b = r.body, m = P.mods, v = (8.3 + 6.6 * clamp(windup, 0, 1)) * G.combat.lift(m.launch) * Math.pow(P.mass / 380, 0.28) * (1 + 0.03 * Math.min(5, R.n)), up = 0.62, w = 6 + G.rng.range(0, 4), x = fwdX(P.yaw), z = fwdZ(P.yaw); learned().home++; b.ghost = false; b.age = 0;
    b.setVelocity(x * v * Math.cos(up), v * Math.sin(up), z * v * Math.cos(up), w * z, 0, -w * x); eyes(); G.slowmo(0.2, 0.32, 0.55); E.emit('rally:home', { rec: r, n: R.n, cow: R.cow }); release('home');
  }
  /** Nobody took him. He slides down your face and sits at your feet. */
  function drop(quiet = false) {
    const r = R.rec, b = r.body, c = b.com, dx = c.x - P.pos.x, dz = c.z - P.pos.z, d = Math.hypot(dx, dz) || 1; b.hold = false; R.swung = null;
    if (!quiet && saves.size < 3) { const kid = G.ai.moose.calves.find((q) => q.catch && !saves.has(q) && Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z) < 11 && q.catch(R)); if (kid) { saves.add(kid); R.leg = 'kid'; R.eta = 0.34; E.emit('rally:save', { calf: kid.calf, actor: kid, rec: r }); return; } }
    b.setVelocity((dx / d) * 1.2, 0.9, (dz / d) * 1.2, 0.5 * fz, 0, -0.5 * fx); r.x = c.x; r.z = c.z; if (!quiet) { learned().drops++; P.recoil(0.06, 0); G.shake(0.3, 0.2); E.emit('rally:drop', { rec: r, n: R.n, cow: R.cow, x: c.x, y: c.y, z: c.z }); } release('drop');
  }
  /** Somebody small stood under him. One more chance. */
  R.bounce = (from) => { if (!R.rec || R.leg !== 'kid') return; touch(from); R.leg = 'pass'; lob(nose(), 1.45); eyes(); };
  /** From here on he is an ordinary man in the air. */
  function release(why = 'over') { const r = R.rec, n = R.n, L = learned(); if (r && n > (L.best || 0)) L.best = n; const cow = R.cow, need = R.need; if (r?.body) { r.body.hold = r.body.ghost = false; } if (r) { r.rally = n; r.best = best; } R.rec = R.leg = R.cow = R.swung = null; R.still = 0; hud.cue = null; G.hud.rally = null; if (r) E.emit('rally:over', { rec: r, n, need, cow, why }); }

  R.update = (dt) => {
    const r = R.rec; if (!r || !(dt > 0)) return; if (r.done || r.landing || !r.body || r.actor?.removed || !P.alive || G.fight?.phase || P.locked) return release(r.landing ? 'landed' : P.locked ? 'locked ' + P.locked.type : 'over'); const real = dt / Math.max(0.02, G.rate || 1), L = learned(), a = R.cow; hud.ring = damp(hud.ring, P.winding ? P.windup : 0, 30, real);
    if (R.leg === 'kid') { if ((R.eta -= dt) < -0.6) release('drop'); return; }
    if (R.leg === 'away') { if (!a || a.removed) return release(); R.eta -= dt; steer(hoof(a), dt); if (R.eta < -0.35) release(); return; }
    const first = !L.backs; if (!R.still) R.eta -= dt; if (R.swung !== null) { if (R.eta <= 0.015) give(R.swung); return; }
    if (R.eta > 0.02) steer(nose(), dt); if (P.charging && R.eta < 0.05) { P.endCharge('hit'); return give(1); }
    if (first) {                                                             // the very first one waits for you, for as long as it takes
      hud.cue = R.eta < 0.3 || R.still ? 'now' : null; if (R.still || R.eta <= 0.02) { R.still += real; r.body.hold = true; G.tempo(0.03); if (P.winding) return give(0); if (R.still > 3.4 && !asked) { asked = true; spoke = 0; man(RALLY.waiting); } if (R.still > 11) give(0); } return;
    }
    if (L.backs < 6 && R.eta < 0.34) G.tempo(0.4); hud.cue = !L.home && R.n > 1 && R.eta < 1.2 ? 'hold' : L.backs < 9 && R.eta < grace() ? 'now' : null;
    if (P.winding && R.eta <= 0.02) return give(P.windup); if (R.eta < -LATE) drop();
  };
  R.clear = () => { if (R.rec) release(); };
  /** The test player taps when the time has come, more or less. Now and then somebody good holds. */
  R.bot = (I, skill = 0.6) => {
    if (R.leg !== 'pass') return false; if (R.plan?.rec !== R.rec || R.plan.n !== R.n) R.plan = { rec: R.rec, n: R.n, at: 0.1 + G.rng.gauss() * lerp(0.17, 0.04, skill), skip: G.rng.chance((1 - skill) * 0.22), hold: R.n > 2 && G.rng.chance(0.3), done: false }; const p = R.plan;
    if (p.hold) { if (!p.done && R.eta < 1) { p.done = true; I.press('attack', 'bot'); } return true; } if (!p.done && !p.skip && (R.still ? R.still > 0.5 : R.eta < p.at)) { p.done = true; I.tap('attack'); } return true;
  };
  E.on('rally:over', () => { if (R.plan?.hold) G.input.release('attack', 'bot'); });
  return R;
}
