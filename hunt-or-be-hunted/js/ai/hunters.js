// The people of the valley. They are the ball, the audience and the threat.
//   perception.js what they notice · calm.js lives before that · hunt.js what they do about it · charge.js when you come at them
//   shooting.js fair guns · aftermath.js the flight and the walk home · speech.js one voice at a time · types/ who is who
import { dist2, yawTo, wrapPi } from '../core/math.js';
import { createNav } from './hunters/nav.js';
import { createSpeech } from './hunters/speech.js';
import { createPerception } from './hunters/perception.js';
import { createGuns } from './hunters/shooting.js';
import { createGear } from './hunters/gear.js';
import { createPerch } from './hunters/perch.js';
import { createPanic } from './hunters/charge.js';
import { createPerson } from './hunters/person.js';
import { typeOf } from './hunters/types.js';
import { huh, search, gawk, chased, witness, flee, stagger, triumph } from './hunters/hunt.js';
import { down, limp, airTime, stretch } from './hunters/aftermath.js';
import { paperwork } from './hunters/types/ranger.js';
import { isTree } from './hunters/moves.js';

export function create(G) {
  const P = G.player, E = G.events, list = []; let parties = 100;
  /** Shared by everything in ai/hunters/. people = everybody, list = those still officially hunting. */
  const H = { G, list, people: [], routes: 1, charge: null, brushT: 8, remarkT: -99, meddledT: -99, watcher: null, typeOf, placed: new Set(), trail: [] };
  H.nav = createNav(G); H.speech = createSpeech(H); H.eyes = createPerception(H); H.guns = createGuns(H); H.gear = createGear(H); const panic = createPanic(H), perch = createPerch(H); H.hangOn = perch.hangOn; H.knock = perch.knock; H.panic = panic;

  const SCRIPTS = { calm: (a) => a.type.calm(a), alarm: (a) => a.type.alarm(a), huh, search: (a) => (a.type.search || search)(a), gape: gawk, chased, witness, flee, triumph: (a, by) => (by === 'nap' ? paperwork(a) : triumph(a, by)), down: (a) => (a.type.down || down)(a), after: limp, stagger: (a) => (a.type.stagger || stagger)(a), react: (a, d) => panic.react(a, d) };
  H.script = (a, stage, data) => SCRIPTS[stage](a, data);
  /** You have your hands full: a fight, a dance, a bear trap, three darts. People have manners about that. */
  H.engaged = () => !!(P.locked || G.hud.fight || G.hud.court);
  /** One remark about it from the whole crowd is plenty. */
  H.remark = (a, key, delay = 0) => { if (G.time - H.remarkT < 9) return; H.remarkT = G.time; H.speech.line(a, key, 'react', { delay }); };
  /** Somebody who is here but not on anybody's list. */
  H.extra = (def, o) => { const a = createPerson(H, def, o); H.people.push(a); return G.addActor(a); };
  H.offDuty = (a) => { const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
  H.forget = (a) => { H.offDuty(a); const i = H.people.indexOf(a); if (i >= 0) H.people.splice(i, 1); H.speech.hush(a); };
  /** Everyone on their feet who arrived with this person, themselves included. The first one leads. */
  const together = (a, q) => q.squad === a.squad && q.alive && q.type.social && dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z) < 45;
  H.party = (a) => (a.squad && a.type.social ? list.filter((q) => together(a, q)) : [a]);
  H.leader = (a) => { if (a.squad && a.type.social) for (const q of list) if (together(a, q)) return q === a ? null : q; return null; };
  /** Nobody likes being out here alone. Somebody relaxed nearby to walk with, or null. */
  H.pal = (a) => { if (!a.type.social || a.dist < 55 || H.party(a).length > 1) return null; let best = null, bd = 130; for (const q of list) { if (q === a || !q.alive || !q.type.social || q.stage !== 'calm' || q.oblivious || q.asleep || q.dist < 45) continue; const d = dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z); if (d < bd && H.party(q).length < 3) { bd = d; best = q; } } return best; };
  H.join = (a, q) => { a.squad = q.squad ||= ++parties; };
  H.friendOf = (a, r) => { let best = null, bd = r; for (const q of H.people) { if (q === a || !q.alive || q.perched || q.retired || q.stage === 'react') continue; const d = dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z); if (d < bd) { bd = d; best = q; } } return best; };
  H.place = (kind, at) => { const p = G.props.place?.(kind, at); if (p) H.placed.add(p); return p; }; H.unplace = (p) => { if (p && H.placed.delete(p)) p.remove(); };

  // ---------- what happens to one happens in front of the others ----------
  E.on('launch:start', (rec) => {
    const a = rec.actor, ours = a.H === H, fear = !ours ? (a.kind === 'bull' ? 0.35 : 0) : a.def.hp > 1 ? 0.45 : 0.27;
    if (ours) { a.rec = rec; if (a.rack) a.rack.broken = true; const secs = airTime(rec.body); a.flights = (a.flights || 0) + 1; H.speech.say(a, stretch(H.speech.pick(a, a.flights > 1 ? 'again' : 'launched'), secs), 'scream', { secs }); }
    const seen = list.filter((q) => q !== a && q.alive && !q.asleep && !q.oblivious && dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z) < 75).sort((p, q) => dist2(p.pos.x, p.pos.z, a.pos.x, a.pos.z) - dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z)); H.watcher = seen[0] || null;
    for (const q of seen) { const d = dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z); if (d > 30 && G.sight({ x: q.pos.x, y: q.pos.y + q.eyeH, z: q.pos.z }, { x: a.pos.x, y: a.pos.y + 3, z: a.pos.z }) < 0.15) { H.eyes.point(q, a.pos.x, a.pos.z); q.detect = Math.max(q.detect, 0.35); continue; } if (!q.type.stoic) q.nerve -= fear; if (!['calm', 'huh', 'search', 'alarm', 'gape'].includes(q.stage) || q.type.aloof || q.perched) continue;
      // Most of them have to watch. A cool one keeps his cheek on the stock and uses the moment.
      if (q.stage === 'alarm' && q.armed && q.nerve > 0.2 && G.rng.chance(0.45)) { if (H.watcher === q) H.speech.line(q, 'witness', 'react', { delay: 0.8 }); continue; } q.go('witness', rec); }
  });
  E.on('player:bellow', () => { for (const a of H.people) { if (!a.alive || a.dist > 28 || a.oblivious) continue; if (P.mods.doom && a.armed && !a.type.stoic) { H.gear.hurl(a); a.nerve = -1; H.speech.line(a, 'doom', 'panic'); a.go('flee'); continue; } if (a.aiming > 0) { a.aiming *= 0.25; if (G.rng.chance(0.5)) H.speech.line(a, 'flinch', 'shout'); } a.nerve -= 0.04; } });
  E.on('player:death', ({ by }) => { for (const a of H.people) if (a.alive && !a.retired && a.dist < 60 && !a.perched && !a.asleep) a.go('triumph', a === by); });
  E.on('bear:roar', ({ x, z }) => { for (const a of list) if (a.alive && !a.perched && !a.oblivious && dist2(a.pos.x, a.pos.z, x, z) < 32 && a.stage !== 'react') { H.speech.line(a, 'beast', 'panic'); a.nerve = Math.min(a.nerve, 0); if (a.unaware) { a.unaware = false; a.detect = 0.4; } a.go('flee'); } });

  /** Whoever fires into a duel or a dance has two of them to talk to. He does not stay for the conversation. */
  const meddled = (a, beast) => { if (a?.H === H && a.alive && !a.retired && !a.perched && !a.type.unshaken?.(a)) a.go('chased', beast); };
  E.on('fight:truce', ({ rival, hunter }) => meddled(hunter, rival)); E.on('court:draw', ({ cow, by }) => meddled(by, cow));

  /** You stepped in it. */
  H.trapPlayer = (t) => {
    const secs = 1.6; if (P.charging) P.endCharge('trap'); P.vel.set(0, 0, 0); P.hurt(10, { from: t, by: t.by, kind: 'trap' }); if (!P.alive || P.locked) return; let left = secs; const lock = { type: 'trap', input: true, move: true, update(dt) { P.vel.set(0, 0, 0); if ((left -= dt) <= 0 || !P.alive) { if (P.locked === lock) P.locked = null; if (!G.progression.loot?.includes('trap') && G.rng.chance(0.35)) G.director.snag('trap'); } }, bot() {} };
    P.locked = lock; E.emit('player:trapped', { t: secs }); for (const a of list) if (a.alive && a.dist < 90) { H.eyes.point(a, t.x, t.z); if (a.unaware) a.detect = Math.max(a.detect, 0.3); }
  };

  /** Now and then the walk of somebody who has not noticed you leads right past the tree you are pretending to be. */
  function errands(dt) {
    if ((H.brushT -= dt) > 0 || !isTree(G)) return; H.brushT = 1; const a = list.filter((q) => q.alive && q.stage === 'calm' && !q.errand && !q.type.busy && !q.oblivious && !q.asleep && q.detect < 0.18 && q.dist > 4 && q.dist < 60 && !H.leader(q)).sort((p, q) => p.dist - q.dist)[0]; if (!a) return; H.brushT = 25; a.errand = 'brush';
  }

  /** Come anywhere near the dock and somebody who told his wife he was hunting is sitting at the end of it. Nobody saw him get there. */
  let fished = false, askT = 0;
  function outing(dt) {
    if (fished || (askT -= dt) > 0) return; askT = 1.5; const { HEAD, docked } = H.nav, d = dist2(P.pos.x, P.pos.z, HEAD.x, HEAD.z); if (d < 60 || d > 175 || G.env.season === 1 || G.env.night > 0.3 || !docked() || (d < 140 && Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, HEAD.x, HEAD.z) - P.yaw)) < 0.9)) return;
    const a = list.find((q) => q.alive && q.type.social && q.stage === 'calm' && !q.oblivious && !q.opts.avenge && !q.pin && q.squad !== 9 && q.dist > 90 && !H.leader(q) && !H.guns.onScreen(q)); if (!a) return; fished = true; for (const q of H.party(a)) { q.trip = 'new'; q.go('calm'); }
  }

  /** Where you have been lately, one point every couple of metres. Trackers read it. */
  function leaveTrail() { const t = H.trail, q = t[t.length - 1]; if (q && dist2(q.x, q.z, P.pos.x, P.pos.z) < 2.2) { q.t = G.time; return; } if (P.grounded && P.swim < 0.3) t.push({ x: P.pos.x, z: P.pos.z, t: G.time }); if (t.length > 170) t.splice(0, 20); }

  const api = {
    list,
    /** Put a person in the world. def from content/hunters.js. o: {x, z, yaw, name, squad, activity, injuries, returning, stand, avenge, oblivious} -> actor */
    spawn(def, o = {}) { const a = H.extra(def, o); list.push(a); return a; },
    /** Tell somebody roughly where the moose is. */
    hint(a, x, z) { a.hunch ??= { x, z }; a.hunch.x = x; a.hunch.z = z; },
    clear() { for (const a of H.people.slice()) G.removeActor(a); H.speech.clear(); H.guns.clear(); H.gear.clear(); panic.clear(); for (const p of [...H.placed]) H.unplace(p); H.charge = null; H.brushT = 8; H.remarkT = H.meddledT = -99; H.watcher = null; fished = false; list.length = H.trail.length = 0; },
    update(dt) { if (!(dt > 0)) return; H.routes = 1; leaveTrail(); H.guns.update(); panic.update(); H.gear.update(dt); H.speech.update(dt); errands(dt); outing(dt); },
  };
  return api;
}
