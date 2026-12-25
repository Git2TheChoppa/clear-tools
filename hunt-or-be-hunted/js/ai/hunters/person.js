// One person. Senses feed a script, the script steers the legs and the pose, and sooner or later physics takes over.
import * as THREE from 'three';
import { clamp, lerp, damp, wrapPi, dist2, yawTo, fwdX, fwdZ, hashStr } from '../../core/math.js';
import { isShe } from '../../content/hunters.js';
import { HUH, SURE } from './perception.js';

const FAR = 150, HIDE = 260;                             // metres: think less often, stop drawing
const DEEP = new Set(['down', 'after', 'react', 'stagger', 'witness', 'chased', 'flee', 'triumph']);   // stages that suspicion does not interrupt
const EASY = new Set(['calm', 'huh', 'search']);
const BENCH = 0.7, low = new THREE.Group(); low.position.y = -BENCH;
const AHEAD = new THREE.Vector3(0, 0, -1), ray = new THREE.Vector3();

export function createPerson(H, def, o = {}) {
  const { G, nav } = H, P = G.player, E = G.events, R = G.rng, T = H.typeOf(def), hurt = o.injuries?.length || 0;
  const a = {
    // what the rest of the game reads
    kind: 'hunter', def, name: o.name || def.name, launchable: true, alive: true, radius: 0.38, pos: new THREE.Vector3(o.x, G.terrain.heightAt(o.x, o.z), o.z), yaw: o.yaw ?? R.range(0, 6.283), hp: def.hp || 1, massK: def.massK || 1,
    unaware: true, detect: 0, aiming: 0, speed: 0, squad: o.squad || 0, hidden: !!T.hidden, scent: { kind: 'human', lines: def.scent },
    // character
    H, type: T, opts: o, skill: clamp(def.skill + (o.avenge ? 0.1 : 0) + (o.squad === 9 ? 0.2 : 0) + Math.min(0.2, ((G.run?.year || 1) - 1) * 0.05)), nerve: (T.nerve ?? 0.5) + (o.avenge ? 0.5 : 0) + (o.squad === 9 ? 0.25 : 0) + R.range(-0.1, 0.1), side: R.sign(), legs: Math.max(0.5, 1 - hurt * 0.09), limp: o.injuries?.includes('crutch') ? 'crutches' : hurt > 2 ? 'limp' : null,
    // senses, see perception.js
    dist: dist2(o.x, o.z, P.pos.x, P.pos.z), eyes: T.eyes ?? 105, ears: T.ears ?? 1, wits: T.wits ?? 1, forget: T.forget ?? 0.08, eyeH: 1.62 * (def.scale || 1), focus: 1, gaze: 0, asleep: false, oblivious: !!o.oblivious, sight: 0, notice: 0, blind: 9, glanceT: R.next() * 0.15, clue: { x: o.x, z: o.z, t: -99 }, huhT: 0, sureT: 0,
    // body
    t: 0, lag: 0, head: 0, goal: null, arrived: false, jam: 0, path: null, planks: false, back: false, face: null, look: null, turnTo: null, act: null, gait: null, steer: 0, steerT: 0, perched: false, seated: false, armed: def.weapon !== 'none', hatless: false, open: false, shots: 0, shotT: -99, st: {}, lookAt: { x: 0, y: 0, z: 0 },
    // script
    stage: 'calm', next: 'calm', data: null, script: null, body: null, rec: null, retired: false,
  };
  a.head = a.yaw; a.aimSkill = T.aim ?? lerp(0.9, 1, a.skill);
  a.model = T.model ? T.model(a) : G.humans.spawn({ ...def.outfit, who: def.id, scale: def.scale, armed: a.armed, weapon: def.weapon, injuries: o.injuries, seed: hashStr(a.name) % 9973, name: a.name, female: def.generic ? isShe({ id: def.id, name: a.name, def }) : undefined }); let shown = true, beam = null;

  // ---------- script supervisor ----------
  /** Ask for another stage. It starts at the next step, never in the middle of this one. */
  a.go = (stage, data = null) => { if (a.next === 'down' || (a.stage === 'down' && !a.alive && stage !== 'after')) return; a.next = stage; a.data = data; };
  const reset = () => { a.bench(false); a.goal = a.face = a.look = a.act = a.gait = null; a.back = a.asleep = a.open = false; a.aiming = a.gaze = 0; a.focus = 1; };
  const stop = () => { const s = a.script; a.script = null; try { s?.return(); } catch (e) { fail(e); } reset(); };
  let failed = 0; const fail = (e) => { if (failed++ < 3) console.error(`[hunters] ${a.name} (${a.stage}):`, e); };
  function drive(dt) {
    try {
      if (a.next) { const s = a.next; stop(); a.next = null; a.stage = s; a.script = H.script(a, s, a.data); if (a.script.next().done) a.script = null; }
      else if (a.script) { if (a.script.next(dt).done) a.script = null; }
      if (!a.script && !a.next) a.go(!a.alive ? 'down' : a.retired ? 'after' : a.unaware ? 'calm' : a.nerve <= 0 ? 'flee' : 'alarm');
    } catch (e) { fail(e); a.script = null; reset(); a.next = a.alive ? 'calm' : 'down'; }
  }

  // ---------- knowing about you ----------
  /** Now they know. quiet = whatever they are about to do says it better than a line would. */
  a.alarm = (quiet = false) => {
    a.unaware = false; a.hidden = false; a.oblivious = false; a.detect = Math.max(a.detect, 0.8); H.eyes.point(a, P.pos.x, P.pos.z); E.emit('hunter:alert', { hunter: a }); if (!quiet) H.speech.line(a, P.mods.orange && R.chance(0.4) ? 'orange' : 'alert', 'alert'); if (!DEEP.has(a.stage)) a.go('alarm');
    // Shouting distance looks up at once. Everybody else hears about it on the radio and gets a move on.
    for (const q of H.people) if (q !== a && q.alive && q.unaware && !q.oblivious && !q.retired) { if (dist2(q.pos.x, q.pos.z, a.pos.x, a.pos.z) < 28) { q.detect = Math.max(q.detect, 0.36); H.eyes.point(q, P.pos.x, P.pos.z); } else if (a.armed) { q.hunch ??= { x: 0, z: 0 }; q.hunch.x = P.pos.x; q.hunch.z = P.pos.z; q.rushT = G.time + 35; } }
  };
  function senses(dt) {
    H.eyes.update(a, dt); a.huhT -= dt; if (T.aloof) return;
    // Two large animals are busy with each other: he does not raise the alarm, he gets his phone out. The rest can wait until it is over.
    if (a.unaware) { if (a.detect >= SURE && H.engaged() && !T.busy && !a.pin) { a.detect = SURE - 0.01; if (EASY.has(a.stage) && !a.next) a.go('gape'); } else if (a.detect >= SURE) a.alarm(); else if (a.detect >= HUH && a.stage === 'calm' && a.huhT <= 0 && !a.next) a.go('huh'); }
    else if (a.detect < 0.05 && a.stage === 'alarm' && G.time > a.sureT) { a.unaware = true; a.detect = 0; a.huhT = 5; E.emit('hunter:lost', { hunter: a }); H.speech.line(a, G.time - a.shotT < 25 && !(a.def.barks.lost || []).length && R.chance(0.5) ? 'lostShot' : 'lost', 'talk'); a.go('calm'); }
  }

  // ---------- legs ----------
  a.setGoal = (x, z, speed, near = 1.2) => {
    x = nav.boards(x, z); if (nav.cornered(a.pos.x, a.pos.z) && !nav.onDock(x, z) && dist2(x, z, a.pos.x, a.pos.z) < 7.5) { a.goal = null; return; }
    const g = a.goal; if (!g || dist2(g.x, g.z, x, z) > 6) { a.path = null; a.pathT = 0; a.jam = 0; } if (g) { g.x = x; g.z = z; g.speed = speed; g.near = near; } else a.goal = { x, z, speed, near }; a.arrived = false;
  };
  /** The next point to head for: straight there if the way is open, else along a planned route. */
  function waypoint(g, d, dt) {
    const pier = nav.pier(a.pos, g); a.planks = !!pier && (pier !== nav.GATE || nav.onDock(a.pos.x, a.pos.z)); if (a.planks) return pier; if (pier) g = pier;
    if ((a.pathT -= dt) <= 0) {
      a.pathT = 2.5; const q = a.path, on = q && q.length > 1 && a.jam < 0.1 && dist2(q.x, q.z, g.x, g.z) < 8;      // still good, if the goal has not wandered off
      if (nav.open(a.pos.x, a.pos.z, g.x, g.z)) a.path = null; else if (!on) { if (H.routes > 0) { H.routes--; a.path = nav.route(a.pos.x, a.pos.z, g.x, g.z); if (a.path) { a.path.x = g.x; a.path.z = g.z; } } else a.pathT = 0.1; }
    }
    const p = a.path; if (p) { while (p.length > 1 && dist2(p[0].x, p[0].z, a.pos.x, a.pos.z) < 5) p.shift(); if (p.length > 1) return p[0]; } return g;
  }
  function legs(dt) {
    const pos = a.pos, g = a.goal, depth = Math.max(0, G.terrain.waterDepthAt(pos.x, pos.z)); let want = 0;
    if (g) {
      const d = dist2(pos.x, pos.z, g.x, g.z); if (d < g.near) a.arrived = true; else {
        const w = waypoint(g, d, dt), dir = yawTo(pos.x, pos.z, w.x, w.z); want = Math.min(g.speed, w === g ? 0.5 + (d - g.near) * 1.8 : 9) * a.legs * (1 - 0.45 * clamp(depth));
        if ((a.steerT -= dt) <= 0) { a.steerT = 0.12; a.steer = a.back || a.planks ? 0 : wrapPi(nav.steer(pos.x, pos.z, dir, a.head, Math.max(a.speed, 1), a.side, a.radius) - dir); }
        a.head += clamp(wrapPi(dir + a.steer - a.head), -dt * 6, dt * 6);
      }
    }
    a.speed = want > a.speed ? Math.min(want, a.speed + dt * (want > 3 ? 9 : 4)) : Math.max(want, a.speed - dt * 11);
    if (a.speed > 0.02) {
      const x0 = pos.x, z0 = pos.z; pos.x += fwdX(a.head) * a.speed * dt; pos.z += fwdZ(a.head) * a.speed * dt; crowd(); G.colliders.resolve(pos, a.radius); const r = Math.hypot(pos.x, pos.z); if (r > 452) { pos.x *= 452 / r; pos.z *= 452 / r; }
      const got = Math.hypot(pos.x - x0, pos.z - z0); if (g && got < a.speed * dt * 0.35) { if ((a.jam += dt) > 0.7 && a.pathT > 0.4) { a.side *= -1; a.pathT = 0; a.jam += 0.3; } } else a.jam = Math.max(0, a.jam - dt * 0.5);
    } else crowd();
    // which way the body points
    let y = null; if (a.face === 'player') y = yawTo(pos.x, pos.z, P.pos.x, P.pos.z); else if (a.face === 'clue') y = yawTo(pos.x, pos.z, a.clue.x, a.clue.z); else if (a.face !== null) y = a.face; else if (a.speed > 0.15) y = a.back ? a.head + Math.PI : a.head; else if (a.turnTo) y = yawTo(pos.x, pos.z, a.turnTo.pos.x, a.turnTo.pos.z);
    if (y !== null) { const e = wrapPi(y - a.yaw), m = (T.turn ?? 5.5) * dt; a.yaw = wrapPi(a.yaw + clamp(e * (1 - Math.exp(-9 * dt)), -m, m)); }
    pos.y = damp(pos.y, Math.max(nav.ground(pos.x, pos.z, pos.y), -1.1), 18, dt);
  }
  /** Personal space, including the moose's. */
  function crowd() {
    const pos = a.pos; for (const q of H.people) { if (q === a || q.perched || (q.body && q.stage === 'down')) continue; const dx = pos.x - q.pos.x, dz = pos.z - q.pos.z, d = Math.hypot(dx, dz); if (d < 0.75 && d > 1e-4) { pos.x += (dx / d) * (0.75 - d) * 0.5; pos.z += (dz / d) * (0.75 - d) * 0.5; } }
    if (a.dist > 4 || !P.alive || P.charging) return; const fx = fwdX(P.yaw), fz = fwdZ(P.yaw), t = clamp((pos.x - P.pos.x) * fx + (pos.z - P.pos.z) * fz, -2, 0.1), dx = pos.x - (P.pos.x + fx * t), dz = pos.z - (P.pos.z + fz * t), d = Math.hypot(dx, dz) || 1e-3; if (d > 0.98) return;
    pos.x += (dx / d) * (0.98 - d); pos.z += (dz / d) * (0.98 - d); if (P.speed > 1.4 && G.time - (a.shoveT ?? -9) > 4) { a.shoveT = G.time; H.speech.line(a, 'shove', 'talk'); H.eyes.point(a, P.pos.x, P.pos.z); if (!a.oblivious && !a.retired) a.detect = Math.max(a.detect, 0.6); }
    else if (P.still > 1 && a.unaware && G.time - (a.bumpT ?? -99) > 14) { a.bumpT = G.time; H.speech.line(a, 'bump', 'aside'); }
  }

  // ---------- pose ----------
  /** Sit on something knee-high from here on, or stop. The model takes a proper seat, legs and all, when its origin is well above the terrain, as in a tree stand. So for as long as it lasts it hangs in a frame that lies that much too low. */
  a.bench = (on) => { if (a.seated === on) return; a.seated = on; if (!low.parent) G.scene.add(low); const g = a.model.group; (on ? low : G.scene).add(g); g.position.y += on ? BENCH : -BENCH; };
  function pose(dt) {
    const m = a.model, st = a.st, vis = a.dist < HIDE && !a.inside; if (vis !== shown) { shown = vis; m.setVisible(vis); } if (!vis) return void shine(false);
    if (a.body) { st.speed = 0; st.action = 'fall'; m.update(dt, st); return void shine(true); }
    const moving = a.speed > 0.12; st.speed = a.back ? -a.speed : a.speed; st.t = a.t; st.mood = a.unaware ? 0 : clamp(1.1 - a.nerve, 0.25, 1); st.action = a.act || (moving ? a.gait || a.limp || (a.speed > 2.7 ? 'run' : 'walk') : a.idle || 'idle');
    let L = null; if (a.look === 'player') L = P.eye; else if (a.look) L = a.look; else if (a.turnTo) { L = a.lookAt; L.x = a.turnTo.pos.x; L.y = a.turnTo.pos.y + a.turnTo.eyeH; L.z = a.turnTo.pos.z; } else if (a.gaze || !a.unaware) { L = a.lookAt; const y = a.yaw + a.gaze, w = a.unaware ? 12 : a.dist; if (a.unaware) { L.x = a.pos.x + fwdX(y) * w; L.y = a.pos.y + a.eyeH; L.z = a.pos.z + fwdZ(y) * w; } else L = a.sight > 0.05 ? P.eye : null; } st.look = L;
    st.aimYaw = 0; st.aimPitch = Math.atan2((a.unaware ? a.pos.y + 1.4 : P.pos.y + 1.5) - (a.pos.y + 1.45), Math.max(3, a.dist)); if (st.action === 'aim' || st.action === 'shoot') st.aimYaw = clamp(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw), -0.7, 0.7);
    m.group.position.copy(a.pos); if (a.seated) m.group.position.y += BENCH; m.group.rotation.y = a.yaw; m.update(dt, st); shine(true);
  }
  /** The beam of the headlamp. What it falls on is lit by render/lamps.js. It stays on in flight, which is the best part of the night. */
  function shine(on) {
    on = on && G.env.night > 0.4 && a.dist < 150 && !a.retired && !a.hidden && !T.dark; if (!beam) { if (!on) return; beam = H.gear.beam(); G.scene.add(beam); } beam.visible = on; if (!on) return;
    const p = beam.position, y = a.yaw + a.gaze, fx = fwdX(y), fz = fwdZ(y); if (a.body && a.model.mouthWorld) { a.model.headWorld(p); a.model.mouthWorld(ray).sub(p); }
    else { p.set(a.pos.x + fx * 0.14, a.pos.y + a.eyeH + 0.1, a.pos.z + fz * 0.14); if (!a.unaware && a.sight > 0.05) { ray.subVectors(P.eye, p); ray.y -= 0.5; } else ray.set(fx, -0.13, fz); }
    beam.quaternion.setFromUnitVectors(AHEAD, ray.normalize());
  }

  // ---------- being hit ----------
  /** Take-off. Tells everyone once, then lets combat.js throw the body. */
  a.takeDown = (h) => { a.alive = false; a.aiming = 0; a.bench(false); H.speech.hush(a); if (!a.retired) { E.emit('hunter:down', { hunter: a, hit: h }); H.offDuty(a); } a.unaware = false; a.detect = 0; a.perched = false; a.inside = null; a.next = 'down'; a.data = null; return { launch: true }; };
  a.onHit = (h) => { if (!a.alive || a.removed) return { absorb: true }; if (!a.retired) { const r = T.hit?.(a, h) || tough(); if (r) return r; } return a.takeDown(h); };
  /** More than one hit point, and no opinion of his own about it: the first one costs him his hat. */
  const tough = () => { if (a.hp < 2) return null; a.hp--; H.gear.hat(a, 1.3); H.speech.line(a, 'stagger', 'alert', { delay: 0.25, prio: 90 }); if (a.unaware) a.alarm(true); a.go('stagger'); return { absorb: true }; };
  /** Gone, at the end of this step. */
  a.vanish = () => { a.doomed = true; };
  /** Drives home. If he was on the list he will be back: the director queues him again. */
  a.leave = () => { a.doomed = true; E.emit('hunter:leave', { hunter: a }); const e = a.opts.entry || a.entry; if (e && e.status === 'here' && !e.extra && G.director.day) { e.status = 'waiting'; e.at = G.director.day.t + 25; e.actor = null; } };
  a.disarm = () => { a.armed = false; a.model.setArmed?.(false); };
  a.arm = () => { a.armed = def.weapon !== 'none'; a.model.setArmed?.(a.armed); };

  a.update = (dt) => {
    if (a.removed || !(dt > 0)) return; a.dist = dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z);
    if (a.dist > FAR && a.stage === 'calm') { a.lag += dt; if (a.lag < 0.13) return; dt = a.lag; a.lag = 0; }
    a.t += dt; if (a.turnTo && ((a.turnT = (a.turnT || 3.5) - dt) <= 0 || a.turnTo.removed)) { a.turnTo = null; a.turnT = 0; }
    if (a.alive && !a.retired) senses(dt); drive(dt); if (a.doomed && !a.removed) G.removeActor(a); if (a.removed) return; T.tick?.(a, dt); if (!a.perched && !a.body) legs(dt); pose(dt);
  };
  /** Put the model where the person is, for those who take off in the same breath they arrive. */
  a.settle = () => { a.dist = dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z); pose(1 / 60); };
  a.dispose = () => { a.alive = false; stop(); if (beam) G.scene.remove(beam); T.gone?.(a); a.model.dispose(); H.forget(a); };
  T.setup?.(a, o); a.model.group.position.copy(a.pos); a.model.group.rotation.y = a.yaw; return a;
}
