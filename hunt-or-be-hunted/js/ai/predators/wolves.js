// The pack. Dread first: howls from three sides, then grey shapes that only move when you look away. Then they take turns.
// One wolf shows its teeth behind you while you are busy with another. Face a wolf and it gives ground. Kick the one behind you.
// Lose half and the rest remember an appointment.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapPi, yawTo, dist2, fwdX, fwdZ } from '../../core/math.js';

/** Where the free wolves like to stand, as angles from where you are looking. There is always one behind you. */
const SLOTS = [[], [3.1], [3.1, 0.5], [2.9, 1.7, -0.4], [2.7, -2.4, 1.2, -0.4], [3.1, 2, -2, 0.8, -0.5], [2.8, -2.8, 1.8, -1.8, 0.6, -0.6]];
/** Round a calf, as angles from the line calf to parent: the first ones stand in your way. */
const CUT_OFF = [[], [0.2], [0.3, -2.4], [0.45, -0.45, 3], [0.4, -0.4, 2.4, -2.4], [0.3, -0.5, 1.8, -1.8, 3.1], [0.3, -0.4, 1.4, -1.4, 2.5, -2.5]];
const HOWLS = [0.3, 2.9, 4.9, 6.1];                // seconds at which the first four sing
const NOSE = [
  ['Wolf.', 'Another wolf.', 'He is in no hurry.'], ['Wet dog.', 'Ambition.', 'Third in line for the job.'],
  ['Wolf.', 'Slightly less wolf than the others.', 'There was a beagle.'], ['Cold stone.', 'Patience.', 'Practises the growl when alone.'],
  ['Wet dog.', 'Somebody\'s ham.', 'Mostly here for the company.'], ['Wolf.', 'Juniper.', 'Was told there would be elk.'],
];
const RUMP = 1.9;                                 // you reach this far behind your own eyes
const CROUCH = 5;                                 // metres from your flank where a wolf stops to show its teeth
const LUNGE = 14.6;                               // m/s. You charge a little faster than that and gallop a lot slower
const SNAP = 0.27;                                // seconds between arriving at your leg and closing the jaws: the moment to kick
const STARE = 0.62, NERVE = 0.18;                 // looking this straight at a wolf, for this long, makes it think again...
const COMMIT = 0.62;                              // ...unless it was already this far into its snarl

const LOOSE = new Set(['ring', 'close', 'tell', 'yield', 'doubt', 'feint', 'away', 'leave']);   // not committed to anything it cannot stop doing
const BUSY = new Set(['close', 'tell', 'lunge', 'snap']);                                      // having its turn

export function createWolves(G, legs) {
  const P = G.player, E = G.events, packs = []; let ids = 0;
  const pivot = new THREE.Object3D(), up = new THREE.Vector3(), upright = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const rnd = (a, b) => G.rng.range(a, b);
  const each = (fn) => { for (const p of packs) for (const a of p.wolves) fn(a, p); };
  const shout = (what, a) => E.emit(what, { x: a.pos.x, z: a.pos.z, actor: a });

  // ---------- where everybody is ----------
  const range = (a) => dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
  const toYou = (a) => yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
  const fromYou = (a) => yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z);
  /** How far off the middle of your view it is, signed. */
  const off = (a) => wrapPi(fromYou(a) - P.yaw);
  /** The nearest bit of its prey. For you that is anywhere from chest to rump. */
  const at = { x: 0, z: 0, d: 0, v: 0 };
  function aim(a) {
    const q = a.prey; let t = 0;
    if (q === P) t = clamp(-((a.pos.x - P.pos.x) * fwdX(P.yaw) + (a.pos.z - P.pos.z) * fwdZ(P.yaw)), 0, RUMP);
    at.x = q.pos.x - fwdX(P.yaw) * t; at.z = q.pos.z - fwdZ(P.yaw) * t; at.v = q.speed || 0;
    at.d = dist2(a.pos.x, a.pos.z, at.x, at.z);
  }
  const toPrey = (a) => yawTo(a.pos.x, a.pos.z, at.x, at.z);

  const go = (a, state, hold = 0) => { a.state = state; a.t = 0; a.hold = hold; if (state !== 'lunge' && state !== 'snap') a.aiming = 0; };
  const watch = (a) => { a.st.headYaw = clamp(wrapPi(toYou(a) - a.yaw), -1.25, 1.25); };
  const pace = (a) => (a.speed > 5.5 ? 'run' : a.speed > 0.35 ? 'walk' : 'idle');
  function snow(a, n, size = 0.4) {
    if (!a.shown || G.env.snowCover < 0.3) return;
    G.fx.burst({ x: a.pos.x, y: a.pos.y + 0.12, z: a.pos.z, n, kind: 'puff', color: [0.92, 0.95, 1], size, grow: 0.9, speed: 1.6, up: 0.9, life: 0.7, alpha: 0.6, gravity: -1.5 });
  }

  // ---------- one wolf ----------
  const S = {
    /** On its rise, waiting to sing. Then in through the trees, quickly, while nobody is watching. */
    sing(a, dt) {
      a.song -= dt; const d = range(a);
      if (a.song > 0 || a.pack.songs <= a.rank) { legs.step(a, dt, toYou(a), 0); a.st.action = a.song > 0 ? 'howl' : 'idle'; return; }
      legs.step(a, dt, toYou(a) + a.side * 0.35, d > 40 ? 10 : 0, 5, 5); a.st.action = pace(a);
    },
    /** Its place in the circle, reached by going round and never through. */
    ring(a, dt) {
      const p = a.pack, c = p.centre, stalking = p.phase === 'stalk'; watch(a);
      if (stalking && range(a) < 42 && Math.abs(off(a)) < 0.3) { legs.step(a, dt, a.yaw, 0, 3, 9); a.st.action = 'stalk'; return; }
      // Whoever you are not watching comes closer. Look round and it was thirteen metres away all along.
      a.creep = damp(a.creep, p.phase === 'hunt' && p.quarry === P && Math.abs(off(a)) > 1.25 ? 1 : 0, 1.6, dt);
      const now = yawTo(c.x, c.z, a.pos.x, a.pos.z), sway = Math.sin(G.time * 0.33 + a.id * 2.1) * 0.4, left = wrapPi(c.yaw + a.slot + sway - now), arc = now + clamp(left, -0.5, 0.5), r = lerp(p.r + a.quirk, 8.5, a.creep);
      const x = c.x + c.vx + fwdX(arc) * r, z = c.z + c.vz + fwdZ(arc) * r, gap = Math.max(Math.abs(left) * r, dist2(a.pos.x, a.pos.z, x, z));
      const stay = gap < 1.3 || G.terrain.waterDepthAt(x, z) > a.wade;
      legs.step(a, dt, stay ? toYou(a) : yawTo(a.pos.x, a.pos.z, x, z), stay ? 0 : clamp(gap * 0.9 + c.v * 0.9, 1.4, stalking && gap < 12 ? 8 : 13), 7, 6);
      a.st.action = stalking && a.speed < 4 ? 'stalk' : pace(a);
    },
    /** In front, for show: a step, a snap of the teeth, and back. You were not supposed to look away from this. */
    feint(a, dt) { const fwd = a.t < 0.5; legs.step(a, dt, toYou(a), fwd ? 6.5 : -3.2, 8, 9); a.st.action = fwd ? 'run' : 'stalk'; a.st.k = 0.8; if (a.t > 1.1) go(a, 'ring'); },
    /** Its turn. Comes in low and quiet. */
    close(a, dt) {
      if (a.t > 4.5) return go(a, 'ring'); if (a.eyed > NERVE) return giveGround(a);
      aim(a); if (at.d < CROUCH + 1.2) { go(a, 'tell'); shout('wolf:snarl', a); if (a.prey === P) G.coach?.tip?.('kick', 5, 2); return; }
      legs.step(a, dt, toPrey(a), 11 + Math.min(3, at.v * 0.25), 8, 7); a.st.action = 'run';
    },
    /** Teeth. This is the warning, and it is the only one. */
    tell(a, dt) {
      if (a.eyed > NERVE && a.aiming < COMMIT) return giveGround(a); aim(a); if (at.d > 13) return go(a, 'close');
      a.aiming = Math.min(1, a.aiming + dt / a.pack.tell); a.st.k = a.aiming;
      legs.step(a, dt, toPrey(a), clamp((at.d - CROUCH) * 2.4 + at.v, -1.2, 14), 9, 9); a.st.action = at.v > 3 ? 'run' : 'stalk';
      if (a.aiming >= 1) { go(a, 'lunge'); shout('wolf:lunge', a); snow(a, 5); }
    },
    lunge(a, dt) {
      aim(a); const lead = a.prey === P ? at.d / LUNGE : 0;
      legs.step(a, dt, yawTo(a.pos.x, a.pos.z, at.x + P.vel.x * lead, at.z + P.vel.z * lead), LUNGE, a.t < 0.12 ? 12 : 3, 16); a.st.action = 'lunge'; a.lift = Math.sin(clamp(a.t / 0.5) * Math.PI) * 0.4;
      if (kickedEarly(a)) return; if (at.d < 1.1) go(a, 'snap'); else if (a.t > 0.8) { a.lift = 0; if (P.speed > 8 && range(a) < 24) go(a, 'close'); else runOff(a, 1.6); }
    },
    /** At your leg, deciding which part. */
    snap(a, dt) {
      aim(a); legs.step(a, dt, toPrey(a), at.v + clamp((at.d - 0.8) * 5, 0, 5), 12, 14); a.st.action = 'lunge'; a.lift *= 0.8;
      if (kickedEarly(a) || a.t < SNAP) return; if (at.d < 1.5) bite(a); runOff(a, rnd(1.8, 3.4));
    },
    away(a, dt) { a.lift = 0; legs.step(a, dt, a.flee, 10, 8, 8); a.st.action = 'run'; if (a.t > 0.9 && (range(a) > 11 || a.t > 2.2)) go(a, 'ring'); },
    /** Being looked at. Backs off with its teeth out. */
    yield(a, dt) {
      const d = range(a); if (d < 4.6) return runOff(a, rnd(1, 2)); if (a.t > a.hold) { a.cool = rnd(0.7, 1.6); return go(a, 'ring'); }
      legs.step(a, dt, toYou(a), -3, 8, 8); a.st.action = 'stalk'; a.st.k = 0.7;
    },
    /** A hop to the side, then round behind you, which is where the charge has left you wide open. */
    scatter(a, dt) {
      const hop = 1 - smooth(0.2, 0.42, a.t); a.pos.x += -fwdZ(P.chargeYaw) * a.hop * 11 * hop * dt; a.pos.z += fwdX(P.chargeYaw) * a.hop * 11 * hop * dt; a.lift = Math.sin(clamp(a.t / 0.4) * Math.PI) * 0.4;
      const x = P.pos.x - fwdX(P.chargeYaw) * 9, z = P.pos.z - fwdZ(P.chargeYaw) * 9;
      legs.step(a, dt, hop > 0 ? P.chargeYaw - a.hop * 1.4 : yawTo(a.pos.x, a.pos.z, x, z) - a.hop * 0.5, hop > 0 ? 3 : 12, hop > 0 ? 9 : 4, 10); a.st.action = 'run';
      if (a.t > a.hold) { a.lift = 0; if (a.quit) return leave(a); a.cool = rnd(0, 0.8); go(a, 'ring'); }
    },
    /** You bellowed. It would like a moment. */
    doubt(a, dt) { legs.step(a, dt, toYou(a), a.t < 0.45 ? -2.2 : 0, 6, 8); a.st.action = 'idle'; a.st.headPitch = -0.35; if (a.t > a.hold) go(a, 'ring'); },
    /** In the air. The physics box flies, the wolf goes along with it. */
    tumble(a, dt) {
      const r = a.rec, b = r.body, c = b.com, T = G.terrain; r.t += dt; r.dist = Math.hypot(c.x - r.x, c.z - r.z); r.maxH = Math.max(r.maxH, c.y - r.y - 0.4);
      a.pos.set(c.x, Math.max(T.heightAt(c.x, c.z), c.y - 0.5), c.z); a.st.action = 'tumble'; a.st.k = b.airborne ? 1 : 0.4; ride(a);
      if (r.t < 0.3 || (!b.settled && b.speed > 0.7 && r.t < 5)) return;
      r.done = true; G.physics.remove(b); a.vel = 0; a.depth = T.waterDepthAt(c.x, c.z); const q = a.from.copy(pivot.quaternion); a.yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); go(a, 'rise');
      if (r.by === P && !a.paid) { a.paid = true; G.progression.addXP(10 + r.dist * 0.7, `Wolf, ${r.dist.toFixed(1)} m`, c); }
    },
    /** Lies there. Gets up. Shakes. Looks at you, looks at the others, has a think. */
    rise(a) {
      const t = a.t, g = a.model.group, k = smooth(0.55, 0.95, t); legs.ground(a);
      g.position.set(a.pos.x, a.pos.y + 0.2 * (1 - k) + Math.sin(k * Math.PI) * 0.15, a.pos.z); g.quaternion.copy(a.from).slerp(upright.setFromAxisAngle(Y, a.yaw), k);
      a.st.action = t < 0.6 ? 'tumble' : 'idle'; if (t > 1 && t < 1.5) a.st.headYaw = Math.sin(t * 34) * 0.5; else if (t >= 1.5) watch(a);
      if (t > 2.3) { a.intangible = false; if (a.hp > 0 && !a.quit) runOff(a, rnd(3, 5)); else leave(a); }
    },
    /** Walks off as if that had been the plan. Then runs. */
    leave(a, dt) {
      const d = range(a), wet = a.depth > a.float; legs.step(a, dt, a.flee, wet ? 2 : a.t < a.hold ? 1.5 : 8.6, 3.5, 4); a.st.action = wet ? 'swim' : pace(a);
      if ((a.look -= dt) < 0) { a.look = 1; a.flee = fromYou(a) + a.side * 0.35; }
      if (d > 100 || (d > 42 && Math.abs(off(a)) > 1.1) || a.t > 30) G.removeActor(a);
    },
    /** You are down. They sit. One of them sings. */
    vigil(a, dt) {
      const near = range(a) < 5 + a.quirk * 0.4; watch(a); legs.step(a, dt, near ? a.yaw : toYou(a), near ? 0 : 2.2, 4, 4);
      a.st.action = !near ? 'walk' : a.id % 3 === 0 && a.t > 2.5 ? 'howl' : 'sit';
    },
  };

  /** Turned to face it: it backs off, and whoever is behind you now sees a chance. */
  function giveGround(a) { go(a, 'yield', rnd(0.6, 1)); a.pack.gap = Math.min(a.pack.gap, 0.25); }
  function runOff(a, cool) { a.flee = fromYou(a) + rnd(-0.7, 0.7); a.cool = cool; go(a, 'away'); }
  function leave(a) { Object.assign(a, { quit: true, wade: 99, detect: 0, hidden: true, known: 0, lift: 0, flee: fromYou(a) + rnd(-0.4, 0.4) }); go(a, 'leave', a.hp > 0 ? rnd(0.2, 1) : rnd(1.4, 2.2)); }

  function bite(a) {
    const p = a.pack, q = a.prey; shout('wolf:bite', a);
    if (q === P) P.hurt(lerp(14, 19, p.hard) * G.director.grit() * rnd(0.92, 1.08), { from: a.pos, by: a, kind: 'bite' });
    else if (typeof q.peril === 'number') q.peril = Math.min(1, q.peril + 0.17);
    else if (++p.misses > 1) p.quarry = P;                       // this calf cannot be hurt, so they stop pretending
  }

  /** A back-kick a touch early still counts: hooves are quicker than thumbs. */
  function kickedEarly(a) {
    const d = range(a); if (P.kickT < 0.4 || a.prey !== P || d > 3.15 || Math.abs(off(a)) < 1.75) return false;
    const r = G.combat.hit(a, { kind: 'kick', power: 0.62, dirX: (a.pos.x - P.pos.x) / (d || 1), dirZ: (a.pos.z - P.pos.z) / (d || 1) }); if (!r?.body) return false;
    G.hitstop(45); P.addShake(0.45, 0.35); P.recoil(0.06); G.viewmodel?.impact?.(0.5); G.slowmo(0.2, 0.32, 0.55); P.trackBody(r.body, 1.7);
    E.emit('player:hit', { target: a, kind: 'kick', power: 0.62, perfect: false, rec: r }); return true;
  }

  // ---------- flight ----------
  /** Hit hard enough to fly. The returned record has a body, which is all combat.js needs for the slow motion and the toss. */
  function fling(a, h) {
    const mine = h.by === P, m = P.mods, lift = h.kind === 'kick' ? 0.72 : 0.6;
    const v = (6.8 + 6.6 * clamp(h.power, 0, 1.3)) * (mine ? Math.sqrt(m.launch) * (h.kind === 'kick' ? m.kick : 1) : 1) * (h.perfect ? 1.2 : 1);
    const body = G.physics.add(G.physics.box({ x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z, yaw: a.yaw, hx: 0.17, hy: 0.28, hz: 0.5, mass: 40, friction: 0.55, bounce: 0.3, onContact: (kind, sp, it) => touch(a, kind, sp, it) }));
    body.setVelocity(h.dirX * v * Math.cos(lift), v * Math.sin(lift), h.dirZ * v * Math.cos(lift), h.dirZ * rnd(5, 10), rnd(-5, 5), -h.dirX * rnd(5, 10));
    a.rec = { launch: false, actor: a, name: a.name, kind: h.kind, by: h.by, power: h.power, perfect: !!h.perfect, x: a.pos.x, y: a.pos.y, z: a.pos.z, t: 0, dist: 0, maxH: 0, landing: null, done: false, bowled: 0, combo: 0, body };
    a.intangible = true; a.detect = a.lift = 0; go(a, 'tumble'); shout('wolf:yelp', a); return a.rec;
  }
  /** Put the model where the physics box is. */
  function ride(a) {
    a.rec.body.pose(pivot); up.copy(Y).applyQuaternion(pivot.quaternion); const g = a.model.group; g.quaternion.copy(pivot.quaternion); g.position.copy(pivot.position).addScaledVector(up, -0.5);
  }
  function touch(a, kind, sp, it) {
    const r = a.rec, c = r.body.com;
    if (kind === 'water') { G.fx.splash(c.x, Math.max(0, G.terrain.waterHeightAt(c.x, c.z)), c.z, clamp(sp / 5, 0.4, 1.6)); r.landing ??= 'water'; return; }
    if (it?.kind === 'tree' && it.ref) G.veg.shake?.(it.ref, 0.5);
    if (r.t < 0.15) return; r.landing ??= 'ground'; if (sp < 3) return;
    if (G.env.snowCover > 0.3) snow(a, 6, 0.6); else if (a.shown) G.fx.burst({ x: c.x, y: c.y - 0.2, z: c.z, n: 5, kind: 'puff', color: [0.4, 0.34, 0.24], size: 0.5, grow: 1, speed: 1.6, life: 0.7, alpha: 0.35 });
  }
  /** Your hit, its response. A swipe is half a lesson, a kick or a charge the whole of it. */
  function struck(a, h) {
    if (a.state === 'tumble' || a.state === 'rise') return { absorb: true };
    const beaten = a.hp <= 0; a.hp -= h.kind === 'swipe' || h.kind === 'trample' ? 1 : 2; const r = fling(a, h); if (a.hp > 0 || beaten) return r;
    const p = a.pack; p.down++; E.emit('predator:down', { actor: a }); if (p.down >= Math.ceil(p.n / 2)) quit(p, 1.2); return r;
  }

  // ---------- the pack ----------
  function spawn(n, x, z, target) {
    const hard = clamp(((G.run?.year || 1) - 1) / 6), bearing = yawTo(P.pos.x, P.pos.z, x, z), d0 = dist2(P.pos.x, P.pos.z, x, z), here = d0 < 45, far = clamp(d0, 60, 130);      // here: no overture, they are already standing around you
    const p = { n, hard, tell: lerp(1, 0.75, hard), quarry: target || P, phase: here ? 'stalk' : 'sing', t: here ? 5 : 0, r: 34, gap: 0.8, down: 0, nerve: 1, misses: 0, songs: 0, sort: 0, wet: 0, paid: false, wolves: [], free: [], centre: { x: P.pos.x, z: P.pos.z, vx: 0, vz: 0, yaw: P.yaw, v: 0 } };
    for (let i = 0; i < n; i++) {
      const s = here ? perch(P.yaw + (SLOTS[n] || SLOTS[6])[i % 6], 16, false) : perch(bearing + (i ? (i % 2 ? 1 : -1) * (1.5 + 0.35 * i) : 0), i ? Math.max(45, far * (0.85 - 0.12 * i)) : far, !i);
      const a = { kind: 'wolf', name: 'Wolf', faction: 'predator', pos: new THREE.Vector3(s.x, G.terrain.heightAt(s.x, s.z), s.z), yaw: yawTo(s.x, s.z, P.pos.x, P.pos.z), radius: 0.45, launchable: true, scent: { kind: 'predator', lines: NOSE[i % NOSE.length] }, scentY: 0.7 };
      legs.equip(a, { id: ids++, rank: i, pack: p, prey: P, hp: 2, len: 1.1, hidden: true, state: here ? 'ring' : 'sing', song: 0, slot: 3, quirk: rnd(-2.2, 2.2), cool: rnd(0, 1), hold: 0, flee: 0, nerve: 0, eyed: 0, creep: 0, hop: 1, look: 0, side: i % 2 ? 1 : -1, from: new THREE.Quaternion() });
      a.model = G.creatures.spawn('wolf', { scale: (a.scale = i ? rnd(1.1, 1.22) : 1.3), seed: i + 1, alpha: !i });
      a.onHit = (h) => struck(a, h);
      a.update = (dt) => update(a, dt);
      a.dispose = () => { if (a.rec && !a.rec.done) G.physics.remove(a.rec.body); a.model.dispose(); const k = p.wolves.indexOf(a); if (k >= 0) p.wolves.splice(k, 1); };
      p.wolves.push(a); G.addActor(a);
    }
    packs.push(p); return p.wolves.slice();
  }
  function update(a, dt) {
    a.t += dt; a.cool -= dt; a.st.headYaw = a.st.headPitch = a.st.k = 0; a.eyed = P.alive && Math.abs(off(a)) < STARE && range(a) < 13 ? a.eyed + dt : 0;
    if (P.charging && LOOSE.has(a.state)) dodge(a);
    const flying = a.state === 'tumble' || a.state === 'rise'; S[a.state](a, dt);
    if (a.removed) return; if (!flying) { legs.clear(a, 0.85); legs.pose(a, dt); } else if (!G.noRender) { a.st.speed = 0; a.st.t = a.t; a.model.update(dt, a.st); }
  }
  /** Somewhere to start from: the first singer gets high ground in plain sight, the others get trees. */
  function perch(bearing, d, high) {
    const T = G.terrain, eye = { x: 0, y: 0, z: 0 }; let best = null, top = -1e9;
    for (let i = 0; i < 16; i++) {
      const b = bearing + rnd(-0.4, 0.4), r = d * rnd(0.8, 1.15), x = P.pos.x + fwdX(b) * r, z = P.pos.z + fwdZ(b) * r; if (!legs.free(x, z, 0.8, 0.1)) continue;
      const h = T.heightAt(x, z); eye.x = x; eye.y = h + 1; eye.z = z;
      const s = high ? (h - P.pos.y) * 0.12 + G.sight(P.eye, eye) * 5 : T.forestAt(x, z) * 2 + G.rng.next(); if (s > top) { top = s; best = { x, z }; }
    }
    return best || { x: P.pos.x + fwdX(bearing) * d, z: P.pos.z + fwdZ(bearing) * d };
  }
  /** Call it off. Wolves still on their feet leave in their own time. */
  function quit(p, delay = 0) { if (p.phase !== 'quit') { p.phase = 'quit'; p.t = -delay; } }

  /** Hand out places so that nobody has to walk far: sorted by angle on both sides, then the best rotation. */
  function places(p) {
    const c = p.centre, w = p.free, n = (w.length = 0, p.wolves.filter((a) => a.state === 'ring' || a.state === 'away').forEach((a) => { a.rel = wrapPi(yawTo(c.x, c.z, a.pos.x, a.pos.z) - c.yaw); w.push(a); }), w.length); if (!n) return;
    w.sort((a, b) => a.rel - b.rel); const s = ((p.quarry === P ? SLOTS : CUT_OFF)[n] || w.map((_, i) => 3.1 - (i * 6.2) / n)).slice().sort((a, b) => a - b); let best = 0, least = 1e9;
    for (let k = 0; k < n; k++) { let cost = 0; for (let i = 0; i < n; i++) cost += Math.abs(wrapPi(s[(i + k) % n] - w[i].rel)); if (cost < least) { least = cost; best = k; } }
    for (let i = 0; i < n; i++) w[i].slot = s[(i + best) % n];
  }
  /**
   * Who goes next: rested, close, and well away from where you are looking. Usually from straight behind, where a kick finds it,
   * otherwise from the side, where nothing does until you turn. The longer it takes, the more of them go at once.
   */
  function send(p) {
    let busy = 0, best = null, least = 1e9, front = null; for (const a of p.wolves) if (BUSY.has(a.state)) busy++;
    if (busy >= 1 + (p.n > 4) + (p.t > lerp(14, 8, p.hard))) return;
    const from = G.rng.chance(0.58) ? 3.1 : 1.5;
    for (const a of p.wolves) {
      if (a.state !== 'ring' || range(a) > 30) continue; const o = Math.abs(off(a)); if (o < 0.5 && range(a) < 20) front = a;
      if (a.cool > 0 || (p.quarry === P && o < 1.2)) continue; const s = Math.abs(o - from) + range(a) * 0.04 + rnd(0, 0.5); if (s < least) { least = s; best = a; }
    }
    if (!best) { p.gap = 0.25; return; }
    best.prey = p.quarry !== P && G.rng.chance(0.72) ? p.quarry : P; go(best, 'close'); p.gap = lerp(1.3, 0.8, p.hard) * rnd(0.7, 1.3) * (P.hp < P.maxHp * 0.35 ? 1.8 : 1);
    if (front && G.rng.chance(0.4)) { go(front, 'feint'); shout('wolf:bark', front); }
  }

  const PHASE = {
    /** You hear them before you know where they are. */
    sing(p) {
      const a = p.wolves[p.songs]; if (!p.songs) for (const w of p.wolves) w.known = 0;
      if (a && p.t >= (HOWLS[p.songs] ?? 1e9)) { p.songs++; a.song = 2.6; a.known = G.time + 4; shout('wolf:howl', a); } else if (p.songs >= HOWLS.length) p.songs = 99;
      if (p.t > (p.n > 3 ? 8.4 : 7.4)) { p.phase = 'stalk'; p.t = 0; for (const w of p.wolves) if (w.state === 'sing') go(w, 'ring'); places(p); }
    },
    stalk(p) {
      p.r = lerp(30, 16.5, smooth(0, 4, p.t)); let near = 0; for (const a of p.wolves) { if (range(a) < 24) near++; a.detect = clamp(p.t / 7) * 0.45; }
      if ((p.t > 2.6 && near > 1) || p.t > 8) { p.phase = 'hunt'; p.t = 0; for (const a of p.wolves) { a.detect = 1; a.hidden = false; } }
    },
    hunt(p, dt) {
      const wet = G.terrain.waterDepthAt(P.pos.x, P.pos.z) > 0.9; p.wet = wet ? p.wet + dt : Math.max(0, p.wet - dt * 0.5); p.r = (P.locked ? 26 : p.quarry === P ? 12.5 : 10) + Math.sin(p.t * 0.4) * 1.6;
      p.gap -= dt; if (p.gap <= 0 && !P.locked && !wet) send(p); const dry = p.wet > 13;
      if (p.nerve <= 0 || p.t > 55 || dry) { quit(p); if (P.alive) G.progression.addXP(15, dry ? 'Wolves, unwilling to swim' : p.nerve <= 0 ? 'Out-shouted the pack' : 'Outlasted the pack'); }
    },
    quit(p) {
      if (p.t <= 0) return; let i = 0; for (const a of p.wolves) if (!a.quit && a.state !== 'tumble' && a.state !== 'rise' && p.t > 0.25 * i++) leave(a);
      if (!p.paid && p.down && P.alive) { p.paid = true; G.progression.addXP(25, 'Not on the menu'); E.emit('wolves:quit', { x: P.pos.x, z: P.pos.z, down: p.down }); }
    },
    vigil() {},
  };
  function think(p, dt) {
    p.t += dt; const c = p.centre; if (p.quarry !== P && (p.quarry.removed || !p.quarry.alive)) p.quarry = P; const q = p.quarry;
    c.x = q.pos.x; c.z = q.pos.z; c.v = q.speed || 0; c.yaw = q === P ? P.yaw : yawTo(q.pos.x, q.pos.z, P.pos.x, P.pos.z); c.vx = q === P ? P.vel.x * 0.6 : 0; c.vz = q === P ? P.vel.z * 0.6 : 0;
    if ((p.sort -= dt) <= 0) { p.sort = 0.28; places(p); spread(p.wolves); }
    if (!P.alive && p.phase !== 'quit' && p.phase !== 'vigil') { p.phase = 'vigil'; for (const a of p.wolves) if (a.state !== 'tumble' && a.state !== 'rise') { a.detect = a.lift = 0; go(a, 'vigil'); } }
    PHASE[p.phase](p, dt);
  }
  /** Keep them from walking through each other. */
  function spread(w) {
    for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) {
      const a = w[i], b = w[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (a.intangible || b.intangible || d > 1.7 || d < 1e-3) continue;
      const k = ((1.7 - d) * 0.35) / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
    }
  }

  // ---------- what you do about it ----------
  /** How close each wolf lets a charge come before it moves. Too early and you steer after it, too late and it flies. */
  E.on('player:charge:start', () => each((a, p) => { a.nerve = a.state === 'ring' || a.state === 'away' ? rnd(6, 9.5) : rnd(4, 9); if (p.phase === 'hunt') { p.nerve -= 0.02; p.gap = Math.max(p.gap, 0.5); } }));
  function dodge(a) {
    const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, fx = fwdX(P.chargeYaw), fz = fwdZ(P.chargeYaw), along = dx * fx + dz * fz, side = dz * fx - dx * fz;
    if (along < 0 || along > a.nerve || Math.abs(side) > 2.6) return; a.hop = Math.abs(side) < 0.25 ? a.side : Math.sign(side); go(a, 'scatter', rnd(1.1, 1.6)); snow(a, 4);
  }
  E.on('player:bellow', () => {
    const doom = P.mods.doom; for (const p of packs) {
      let heard = false; for (const a of p.wolves) {
        if (!LOOSE.has(a.state) || range(a) > 32) continue; if (a.quit) { a.hold = 0; continue; }       // one that was strolling off stops pretending
        heard = true; go(a, 'doubt', (doom ? 2.4 : 1.1) * rnd(0.85, 1.2) * Math.max(0.5, p.nerve));
      }
      if (heard) { p.nerve -= doom ? 0.6 : 0.1; p.gap = Math.max(p.gap, 1.4); }
    }
  });

  return {
    spawn, packs,
    update(dt) { for (let i = packs.length - 1; i >= 0; i--) { if (!packs[i].wolves.length) packs.splice(i, 1); else think(packs[i], dt); } },
    clear() { for (const p of packs.splice(0)) for (const a of p.wolves.slice()) G.removeActor(a); },
  };
}
