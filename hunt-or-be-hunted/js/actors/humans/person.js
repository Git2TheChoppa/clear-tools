// One person in the world: their mesh, what they wear and carry, being launched, getting up again, and the model API the rest of the game uses.
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math.js';
import { BONES, BONE as B, CHIN, EARS } from './rig.js';
import { Bones, doll } from './bones.js';
import { DATA_AT, INFO } from './material.js';
import { describe, writePerson, writeHat } from './outfit.js';
import { Pose } from './pose.js';
import { Animator } from './animator.js';
import { ACTIONS, ALIAS, BRINGS, SEATED } from './actions.js';
import { GUNS, LOOSE } from './carry.js';
import { HAT_BOX } from './litter.js';
import { JOINTS, Rag, lyingDown } from './ragdoll.js';
import { pieces } from './wardrobe.js';

const V = THREE.Vector3, Q = THREE.Quaternion, { min, max, abs, hypot, random } = Math, v1 = new V(), v2 = new V(), q1 = new Q(), q2 = new Q(), NOTHING = Object.freeze({}), BEND = (DATA_AT + INFO.bend) * 4;
/** Hats that stay on whatever happens. */
const FIRM = new Set(['none', 'hood']);
/** The balls a body is taken for where it keeps the light from the ground: halfway between two joints, and how big. */
const BALLS = [...['L', 'R'].flatMap((s) => [['foot', 'foot', 0.085], ['toe', 'toe', 0.07], ['shin', 'foot', 0.12]].map(([p, q, r]) => [B[p + s], B[q + s], r])), [B.hips, B.hips, 0.2], [B.chest, B.chest, 0.21], [B.head, B.head, 0.12]];
/** Things that get dropped, not put away, when one of these begins. */
const TOSS = new Set(['panic', 'dive', 'trip', 'climb', 'run']), KEEP = new Set(['freeze']);
const ITEMS = { sandwich: 'sandwich', beer: 'beer', phone: 'phone', selfie: 'selfie', horn: 'horn', call: 'horn', binoculars: 'binoculars', thermos: 'thermos', mug: 'mug', coffee: 'mug', map: 'map', rod: 'rod', fish: 'fish', mallow: 'mallow', marshmallow: 'mallow', tablet: 'tablet', spatula: 'spatula', megaphone: 'megaphone' };

export function createPerson(G, kit, o = {}) {
  const L = describe(G, o), seed = ((o.seed ?? 1) * 0.61803 + L.seed) % 1, P = new Pose(); P.build(L.fem, L.belly); const A = new Animator(P, L, seed), { x, a } = A; a.scale = L.scale;
  const group = new THREE.Group(); group.scale.setScalar(L.scale); const inj = { list: [], bandage: false, armcast: false, neckbrace: false, crutch: false, fullcast: false, halo: false }, gun = GUNS[o.weapon] ? o.weapon : null;
  let lod = 0, held = null, parts = '', stale = true, dirty = true, due = 0, hatOn = L.hat !== 'none', item, forced, rag = null, up = null, moved = false, vis = true, before = null;
  const target = new V(), look = new V(); let looking = false; const last = { x: 0, y: 0, z: 0, yaw: 0, set: false };

  const bones = new Bones(() => refresh()); writePerson(bones.boneMatrices, L); const mesh = doll(kit, bones, new THREE.BufferGeometry()); mesh.frustumCulled = true; group.add(mesh); G.scene.add(group);
  const m = { group, height: 1.8 * L.scale, scale: L.scale, armed: !!gun && o.armed !== false, body: null, hat: hatOn };

  // ---------- what is on them ----------
  /** Swap the index list when something was put on, taken off or changed level of detail. */
  function dress() {
    stale = false; const list = pieces(L, { lod, hat: hatOn, gun: m.armed && (!rag || rag.held) ? gun : null, slung: A.gunMode === 'sling', item: !rag || rag.held ? item : null, inj, crutch: (inj.crutch || A.h.crutch) && !rag }), key = list.join(); if (key === parts && held?.lod === lod) return; parts = key; kit.giveBack(held); held = kit.borrow(list, lod); mesh.geometry = held.geo;
  }
  const flags = () => { for (const k in inj) if (k !== 'list') inj[k] = inj.list.includes(k); if (inj.fullcast) inj.armcast = false; stale = true; };
  inj.list = (o.injuries || []).slice(); flags();

  // ---------- one drawn frame ----------
  /** Where the origin is and how fast it is really going. */
  function track(dt) {
    const g = group.position, yaw = group.rotation.y; a.yaw = yaw; a.cos = Math.cos(yaw); a.sin = Math.sin(yaw); let vx = 0, vz = 0, vy = 0; if (last.set && dt > 1e-4) { vx = (g.x - last.x) / dt; vz = (g.z - last.z) / dt; vy = (g.y - last.y) / dt; if (hypot(vx, vz) > 14 && hypot(g.x - last.x, g.z - last.z) > 0.9) { vx = vz = vy = 0; A.reset(); if (up?.done) up = null; } else if (hypot(vx, vz) > 0.05) moved = true; }
    // In a shop window (trophy room, contact sheet) they walk on the spot.
    if (!moved && abs(st.speed) > 0.05) { vx = -a.sin * st.speed; vz = -a.cos * st.speed; }
    const k = 1 - Math.exp(-dt * 14), s = 1 / L.scale, lx = (vx * a.cos - vz * a.sin) * s, lz = (vx * a.sin + vz * a.cos) * s; if (dt > 1e-4) { a.vx += (lx - a.vx) * k; a.vz += (lz - a.vz) * k; x.rise = vy > 0.4; } a.x = g.x; a.z = g.z; a.still = hypot(a.vx, a.vz) < 0.05 ? a.still + dt : 0; x.backward = a.vz > 0.4; if (abs(a.vx) > 0.6) x.side = -Math.sign(a.vx);
    last.x = g.x; last.y = g.y; last.z = g.z; last.yaw = yaw; last.set = true; const here = root() === G.scene && G.terrain ? G.terrain.heightAt(g.x, g.z) : null; a.groundY = g.y; a.terrain = here !== null && abs(here - g.y) < 0.3 ? G.terrain : null; x.high = here !== null && g.y - here > 0.6; x.lounge = here === null ? smooth(0.2, 0.42, g.y) : 0;
  }
  const root = () => { let q = group; while (q.parent) q = q.parent; return q; };
  const st = { speed: 0, action: 'idle' };
  /** Bring the skeleton up to date. Called by the renderer, or by whoever asks where the muzzle is. */
  function refresh(now = false) {
    if (!dirty) return; if (!now && lod === 2 && due < 0.04 && !A.fresh) return; const dt = min(due, 0.1); due = 0; dirty = false; const arr = bones.boneMatrices;
    if (rag) fall(dt); else { if (up) arise(); track(dt); if (looking) { look.copy(target).sub(group.position); const X = look.x * a.cos - look.z * a.sin; look.z = look.x * a.sin + look.z * a.cos; look.x = X; look.divideScalar(L.scale); } const sling = A.gunMode === 'sling', crutch = A.h.crutch; A.solve(dt, { gun, gunOn: m.armed && !!gun, inj, look: looking ? look : null, far: lod }); if (sling !== (A.gunMode === 'sling') || crutch !== A.h.crutch) stale = true; if (A.h.item !== item) { item = A.h.item; stale = true; } }
    const f = P.fold; arr[BEND] = f.elbL; arr[BEND + 1] = f.elbR; arr[BEND + 2] = f.kneL; arr[BEND + 3] = f.kneR; P.write(arr); bones.boneTexture.needsUpdate = true; mesh.boundingSphere.center.y = rag ? 0 : 1; // new clothes wait for humans.js: the renderer is already holding the old ones
  }

  // ---------- being launched ----------
  const world = (p, out) => out.copy(p).applyMatrix4(group.matrixWorld);
  function joints() { group.updateWorldMatrix(true, false); return JOINTS.map(({ i, at }) => { const p = at ? P.carry(i, at[0], at[1], at[2], v1) : v1.copy(P.p[i]); world(p, v1); return { x: v1.x, y: v1.y, z: v1.z }; }); }
  function fall(dt) {
    const b = rag.body, c = b.com; group.position.set(c.x, c.y, c.z); group.rotation.set(0, 0, 0); rag.sense(dt, G); A.c.rest(); look.copy(kit.lens.position).sub(group.position).divideScalar(L.scale); rag.solve(dt, P, A.c, c, L.scale, look, b.settled && rag.rest > 6, kit.lens !== G.camera);
    const raise = max(rag.ok, rag.wave); if (raise > 0) { P.armGoal('R', 0.9, 0.5, 0.2, 0.35, 0.2, 0, 0, A.goal); const g = P.hand.R; g.p.lerp(thumbsUp(A.goal), raise); g.q.slerp(A.goal.q, raise); g.pole.normalize().lerp(A.goal.pole, raise); } if (inj.fullcast) A.reach(dt, 'L', null, false, 0, inj); A.loose(rag.held && m.armed ? gun : null, rag.held ? item : null, lod, inj);
  }
  /** Arm straight up in the world, whichever way the rest of him lies. */
  function thumbsUp(g) { const s = P.p[B.armR]; g.p.set(s.x * 0.9, s.y + 0.5, s.z * 0.9); g.pole.set(0.5, -0.2, 0.6).applyQuaternion(P.q[B.chest]); v1.set(0, 1, 0); return g.p; }
  /** Gun, hat, sandwich: all of it goes its own way, but leaves together with him, so that a picture of the one has the others in it. */
  function letGo(vel) {
    rag.held = false; group.updateWorldMatrix(true, false); const r = (k) => (random() - 0.5) * 2 * k, sp = hypot(vel.x, vel.z), colours = bones.boneMatrices;
    const send = (bone, opt, f, lift, spin) => { const p = world(P.p[bone], v1), q = q2.copy(group.getWorldQuaternion(q1)).multiply(P.q[bone]); kit.litter.add(m, { colours, scale: L.scale, ...opt }, p, q, { x: vel.x * f + r(0.12 * sp + 0.5), y: vel.y * f + lift + random() * 1.5, z: vel.z * f + r(0.12 * sp + 0.5) }, { x: r(spin), y: r(spin), z: r(spin) }); };
    if (rag.gun) { const g = GUNS[gun]; send(B.gun, { parts: ['gun_' + gun, 'sling_loose'], bone: 'gun', half: g.box, centre: [0, 0, (g.muzzle[2] + 0.335) / 2], mass: 3 }, 0.8, 1.4, 11); }
    if (hatOn && !FIRM.has(L.hat)) { const hat = 'hat_' + (L.hat === 'backcap' ? 'cap' : L.hat); send(B.hat, { parts: [hat, '~' + hat], bone: 'hat', half: HAT_BOX.half, centre: HAT_BOX.centre, mass: 0.4, drag: 1.1 }, 0.95, 1.8, 9); wear(false); }
    if (rag.item && LOOSE[rag.item]) send(B.item, { parts: [rag.item], bone: 'item', half: LOOSE[rag.item], mass: 0.4 }, 0.85, 2, 12);
  }
  /** First frame back under our own steam: take over exactly where physics left him. */
  function arise() {
    const g = group.position; if (hypot(g.x - up.x, g.z - up.z) > 3) { up = null; restore(); return; } if (up.done) return; up.done = true; A.rebase(up.from, { x: g.x, y: g.y, z: g.z, yaw: group.rotation.y }, L.scale); A.fresh = false; A.cut = 0.5; a.vx = a.vz = 0; last.set = false;
  }
  /** The scene starts over (a replay): hat on, gun in hand, nothing on the floor. */
  function restore() { kit.litter.clear(m); if (before) { m.armed = before.armed; wear(before.hat); before = null; } x.dusty = 9; A.reset(); last.set = false; moved = false; stale = true; }
  function wear(v) { v = !!v && L.hat !== 'none'; if (v === hatOn) return; hatOn = m.hat = v; writeHat(bones.boneMatrices, L, v); bones.boneTexture.needsUpdate = true; stale = dirty = true; }

  // ---------- what they are told to do ----------
  function begin(name, speed) {
    const prev = A.act; if (name === 'call' && !x.horn) name = 'talk'; const seat = name === 'sit' || name === 'nap' || (x.sit && SEATED.has(name) && abs(speed) < 0.1) || (x.high && x.sit) ? (x.high ? 'seat' : 'ground') : null; if (seat && !x.sit) x.settling = 0; if (prev === name && x.sit === seat) return; if (prev !== name) { x.t = 0; if (prev === 'getup' && name !== 'getup') x.dusty = x.from === 'feet' ? 9 : 0; if (name === 'getup') x.dusty = 9; else if (up?.done) up = null; }
    if (item && item !== BRINGS[name] && !KEEP.has(name) && TOSS.has(name) && LOOSE[item] && !A.fresh && lod < 2) toss(); x.item = item; x.sit = seat; if (name === 'climb' || name === 'pee' || name === 'nap') x.tree = trunkAhead(); if (name === 'getup' && !up) x.from = prev === 'dive' || prev === 'prone' ? 'front' : 'feet'; if (!A.act) { A.begin(name); A.fresh = true; } else A.begin(name);
  }
  /** Whatever was in the hand is now the ground's problem. */
  function toss() { group.updateWorldMatrix(true, false); const p = world(P.p[B.item], v1), q = q2.copy(group.getWorldQuaternion(q1)).multiply(P.q[B.item]), r = () => (random() - 0.5) * 2; kit.litter.add(m, { parts: [item], bone: 'item', half: LOOSE[item], colours: bones.boneMatrices, scale: L.scale, mass: 0.4 }, p, q, { x: r() * 1.5, y: 2.8 + random(), z: r() * 1.5 }, { x: r() * 9, y: r() * 9, z: r() * 9 }); }
  function trunkAhead() { const g = group.position, fx = -Math.sin(group.rotation.y), fz = -Math.cos(group.rotation.y); let best = null, bd = 1.6; for (const it of G.colliders?.query?.(g.x, g.z, 1.6) || []) { if (it.kind !== 'tree' || it.soft) continue; const dx = it.x - g.x, dz = it.z - g.z, d = hypot(dx, dz); if (d < bd && dx * fx + dz * fz > d * 0.6) { bd = d; best = { near: max(0.1, d - it.r) / L.scale, r: it.r / L.scale }; } } return best; }

  Object.assign(m, {
    /** st: {speed, action, aimYaw, aimPitch, look, mood}. Cheap: the pose is only worked out if somebody is going to see it. */
    update(dt, s = NOTHING) {
      dt = dt > 0 ? min(dt, 0.25) : 0; due += dt; dirty = true; x.t += dt; x.clock += dt; x.settling = min(1, x.settling + dt / 0.7); x.thrown += dt; x.dusty += dt; x.mood = clamp(s.mood ?? 0); x.aimYaw = clamp(s.aimYaw || 0, -1.1, 1.1); x.aimPitch = clamp(s.aimPitch || 0, -0.9, 0.9); st.speed = s.speed || 0; if (rag) return; const l = s.look; if (l && Number.isFinite(l.x + l.y + l.z)) { target.set(l.x, l.y, l.z); looking = true; } else looking = false;
      let name = s.action || 'idle'; name = ALIAS[name] || name; if (!ACTIONS[name]) name = 'idle'; begin(name, st.speed);
    },
    muzzle(out = new V()) { refresh(true); group.updateWorldMatrix(true, false); if (m.armed && gun && !rag) return out.set(...GUNS[gun].muzzle).applyQuaternion(P.q[B.gun]).add(P.p[B.gun]).applyMatrix4(group.matrixWorld); return P.carry(B.chest, 0.1, 1.35, -0.7, out).applyMatrix4(group.matrixWorld); },
    headWorld(out = new V()) { refresh(true); group.updateWorldMatrix(true, false); return P.carry(B.head, 0, CHIN + 0.13, EARS - 0.01, out).applyMatrix4(group.matrixWorld); },
    mouthWorld(out = new V()) { refresh(true); group.updateWorldMatrix(true, false); return P.carry(B.head, 0, CHIN + 0.052, EARS - 0.105, out).applyMatrix4(group.matrixWorld); },
    /** Hand the body over to physics. vel, spin in m/s and rad/s. */
    ragdoll({ vel = NOTHING, spin = NOTHING, onContact } = NOTHING) {
      if (rag) G.physics.remove(rag.body); if (up) { up = null; restore(); } refresh(true); before = { armed: m.armed, hat: hatOn }; const j = joints(); let r = null; const body = G.physics.add(G.physics.humanoid({ x: group.position.x, y: group.position.y, z: group.position.z, yaw: group.rotation.y, scale: L.scale, joints: j, ref: m, onContact: (kind, speed, it, b) => { r?.bump(speed); onContact?.(kind, speed, it, b); } }));
      body.setVelocity(vel.x || 0, vel.y || 0, vel.z || 0, spin.x || 0, spin.y || 0, spin.z || 0); r = rag = new Rag(body, seed); rag.held = true; rag.gun = m.armed && !!gun; rag.item = item; m.body = body; x.sit = null; stale = dirty = true; if (rag.speed > 2.5) letGo(rag.vel); return body;
    },
    /** Physics is done with him. Puts the group where he lies, facing the way he will be facing. */
    standUp() {
      if (!rag) return; refresh(true); const b = rag.body, { from, yaw } = lyingDown(b), p = b.p; G.physics.remove(b); const X = (p[6] + b.com.x) / 2, Z = (p[8] + b.com.z) / 2, Y = G.terrain ? G.terrain.heightAt(X, Z) : b.com.y; up = { x: X, z: Z, from: { x: b.com.x, y: b.com.y, z: b.com.z, yaw: 0 }, done: false }; if (!rag.held && rag.gun) m.armed = false; rag = null; m.body = null; group.position.set(X, Y, Z); group.rotation.set(0, yaw, 0); x.from = from; x.t = 0; x.dusty = 9; A.act = 'getup'; stale = dirty = true;
    },
    setArmed(v) { v = !!v; if (v === m.armed) return; m.armed = v; if (!v) { x.thrown = 0; A.gunMode = ''; } stale = dirty = true; },
    setHat(v) { wear(v); },
    /** Put something in their right hand, whatever they are doing. null: nothing. undefined: up to them. */
    setHeld(kind) { forced = kind === undefined ? undefined : ITEMS[kind] || null; A.forced = forced; stale = dirty = true; },
    setInjuries(list) { inj.list = (list || []).slice(); flags(); dirty = true; },
    setVisible(v) { vis = !!v; group.visible = vis && !m.hidden; },
    /** Gather up whatever he let go of, at once (the replay tidies its set). */
    sweep() { kit.litter.clear(m); },
    dispose() { if (rag) { G.physics.remove(rag.body); rag = null; m.body = null; } kit.litter.orphan(m); kit.people.delete(me); group.parent?.remove(group); kit.giveBack(held); held = null; bones.dispose(); },
  });

  /** What humans.js needs to know. */
  const me = {
    m, group, A,
    /** Once per drawn frame, after physics, seen or not: follow the falling body, lose the gun, then level of detail and shadow by distance from the camera; hidden when too far to matter. */
    detail(d, near, mid, far, shadowR) { if (rag) { const { com: c, vel } = rag.body; if (rag.held && hypot(vel.x, vel.y, vel.z) > 2.5) letGo(vel); group.position.set(c.x, c.y, c.z); group.rotation.set(0, 0, 0); dirty = true; } const e = 1.12, n = lod === 0 ? (d > near * e ? 1 : 0) : lod === 1 ? (d < near ? 0 : d > mid * e ? 2 : 1) : d < mid ? 1 : 2, l = root() === G.scene ? n : 0; if (l !== lod) { lod = l; stale = true; } if (A.fresh && dirty) refresh(true); if (stale) dress(); mesh.castShadow = d < shadowR || l === 0; const hide = d > far; if (hide !== !!m.hidden) { m.hidden = hide; group.visible = vis && !hide; } },
    ground(ball) { if (!group.visible || lod === 2 || root() !== G.scene) return; const floor = rag || a.terrain ? undefined : group.position.y; for (const [i, j, r] of BALLS) { v1.addVectors(P.p[i], P.p[j]).multiplyScalar(0.5).applyMatrix4(group.matrixWorld); ball(v1.x, v1.y, v1.z, r * L.scale, floor); } },
    /** Another camera is looking. */
    turn() { if (rag) dirty = true; },
    say(e) { if (e.who?.model !== m) return; A.talk = min(5, e.secs || 0.5 + String(e.text || '').length * 0.055); A.screaming = e.kind === 'scream'; A.loud = e.kind === 'shout' || e.kind === 'alert' || e.kind === 'panic' ? 0.8 : e.kind === 'whisper' || e.kind === 'mutter' || e.kind === 'aside' ? 0.12 : 0.4; },
  };
  kit.people.add(me); dress(); begin('idle', 0); return m;
}
