// The grey jay. Follows you from tree to tree because large animals usually lead to lunch, and if you stand still long enough you are a tree.
// While it sits on you it lives in the view-model scene, so the flight in changes scenes half way: same picture, different room.
import * as THREE from 'three';
import { damp, wrapPi, smooth } from '../../core/math.js';
import { snagPoints } from '../../actors/antlers.js';
import { feathered, glance, poseBird, fly, takeTrip, ride, settle } from './moves.js';

const { sin, cos, atan2, max, min, abs, hypot, tan, PI } = Math;
const PATIENCE = 3.2;                              // seconds of standing still before you count as furniture
const SWAP = 2.7;                                  // metres from your eyes where it moves from the world into the view-model
const NOSE = [0, -0.082, -0.7];                    // the bridge of your nose, measured from the head bone

export function jay(W) {
  const { G, P, T, rng, eye, troupe } = W, a = feathered(W.take('jay'), rng), room = troupe.closeUp(a), v = new THREE.Vector3(), m = new THREE.Matrix4(), B = a.kind.b;
  let state = 'away', t = 0, wait = 2, next = 0, spot = null, talk = 5, stay = 0, visits = 0; const api = { perched: null };
  Object.assign(a, { scale: 1.12, show: false, act: '', actT: 0 }); const go = (s) => { state = s; t = 0; a.scl[B.perch] = 0; };

  // ---------- out in the trees ----------
  /** The very tip of a sapling, or a dead twig on a bare trunk, about level with your eyes. */
  function branch(lo, hi) {
    const q = W.tree(lo, hi, (k) => (k.h > 1.5 && k.h < 5.5) || (W.bare(k) && k.r > 0.07)); if (!q) return null; if (q.h < 5.5) return { x: q.x, z: q.z, y: q.y + q.h - 0.02, yaw: rng.range(0, 6.28), tree: q };
    const g = atan2(q.x - eye.x, q.z - eye.z) + rng.range(-1.2, 1.2), r = q.r + 0.2; return { x: q.x - sin(g) * r, z: q.z - cos(g) * r, y: q.y + rng.range(2.1, 3.7), yaw: g + rng.sign() * rng.range(0.9, 1.7), twig: g, tree: q };
  }
  function flit(to, speed = 6.5) { spot = to; takeTrip(a, to, { speed, lift: 0.7, kick: 2.4 }); go('trip'); }
  const calm = () => W.you.here && W.night < 0.6 && P.speed < 0.5 && !P.locked && !P.winding && P.swim < 0.1 && P.antlers.size > 0.3 && G.time - P.lastHurt > 9 && !G.actors.some((h) => (h.aiming > 0 || h.detect > 0.6) && hypot(h.pos.x - P.pos.x, h.pos.z - P.pos.z) < 45);
  const alarmed = () => !W.you.here || P.speed > 2.9 || P.charging || P.windup > 0.25 || P.bellowT > 2.8 || P.swipeT > 0 || P.kickT > 0 || P.stun > 0 || P.locked || G.time - P.lastHurt < 0.6 || P.swim > 0.3 || a.spook;
  const inviting = () => P.still > PATIENCE + min(visits, 3) * 2 && calm();

  // ---------- on your head ----------
  /** How the two cameras differ: the view-model is drawn with a longer lens. */
  const lens = () => tan((G.vm.camera.fov * PI) / 360) / tan((G.camera.fov * PI) / 360);
  function toRoom() { v.set(a.x, a.y, a.z).applyMatrix4(m.copy(G.camera.matrixWorld).invert()); a.x = v.x; a.y = v.y; a.z = v.z / lens(); a.yaw = wrapPi(a.yaw - eye.yaw); a.show = false; room.show(true); }
  function toWorld() { v.set(a.x, a.y, a.z * lens()).applyMatrix4(G.camera.matrixWorld); a.x = v.x; a.y = v.y; a.z = v.z; a.yaw = wrapPi(a.yaw + eye.yaw); a.show = true; room.show(false); }
  let seat = null; const at = new THREE.Vector3(), ndc = new THREE.Vector3(), nose = { nose: true, side: 0 };
  /** The best tine in the picture: low, off the crosshair, not off the edge of the screen. */
  function tine() {
    let best = 1e9, got = null; const root = G.viewmodel.root; root?.updateMatrixWorld?.(true);
    for (const b of root?.children || []) { if (!b.isBone || !b.side || (b.side < 0 ? P.antlers.left : P.antlers.right) === false) continue; for (const p of snagPoints({ ...P.antlers, side: b.side })) for (const u of [0.35, 0.7]) { at.fromArray(p.along(u)).applyMatrix4(b.matrixWorld); if (at.z > -0.36) continue; ndc.copy(at).project(G.vm.camera); if (abs(ndc.x) > 0.8 || ndc.y > 0.86 || ndc.y < -0.45) continue; const top = ndc.y - 0.27 / at.z, s = max(0, top - 0.96) * 3 + max(0, ndc.y - 0.4) + abs(abs(ndc.x) - 0.45) * 0.5 + rng.range(0, 0.1); if (s < best) { best = s; got = { bone: b, along: p.along, u, side: b.side }; } } }
    return got || nose;
  }
  function seatAt() {
    if (seat.nose) { const h = G.viewmodel.root?.getObjectByName?.('head') || G.viewmodel.root; at.fromArray(NOSE); if (h) at.applyMatrix4(h.matrixWorld); return at; }
    at.fromArray(seat.along(seat.u)).applyMatrix4(seat.bone.matrixWorld); at.y += 0.004; return at;
  }
  const facing = () => PI - atan2(at.x, -at.z);               // the yaw that looks into your eyes from where it stands
  function move(to) { seat = to; seatAt(); takeTrip(a, { x: at.x, y: at.y, z: at.z, yaw: facing() }, { speed: 2.6, lift: 0.5, kick: 0.9 }); go('shift'); }
  const act = (name, secs) => { a.act = name; a.actT = a.actN = secs; };

  /** One thing at a time, with pauses, like anybody waiting for a bus. */
  function bored() {
    if (seat.nose) { const p = rng.next(); if (p < 0.45) act('stare', rng.range(1.4, 2.6)); else if (p < 0.62) act('peck', 0.62); else if (p < 0.76) act('fluff', 1.1); else act('idle', rng.range(0.7, 1.6)); }
    else { const p = rng.next(); if (p < 0.45) act('peer', rng.range(1.5, 2.4)); else if (p < 0.6) act('peck', 0.62); else if (p < 0.72) act('fluff', 1); else act('idle', rng.range(0.6, 1.5)); }
    if ((a.act === 'stare' || a.act === 'peer') && rng.chance(0.55)) W.call('jay', a, 'soft');
  }
  function onHead(dt) {
    seatAt(); const wobble = P.speed > 1.4; let y = at.y, lean = 0, puff = 0, tilt = 0; if ((a.actT -= dt) < 0) bored(); const k = 1 - a.actT / a.actN; a.beat = 0.7; a.flare = 0; a.spread = wobble && sin(W.t * 1.7) > 0.35 ? 0.6 : 0; a.lookR = 0; a.yaw = damp(a.yaw, a.yaw + wrapPi(facing() - a.yaw), 6, dt);
    if (a.act === 'stare') { const e = sin(W.t * 2.6) > 0.1 ? 1 : -1; a.lookY = k < 0.3 ? 0 : e * 0.95; a.lookP = seat.nose ? 0.42 : -0.3; tilt = k < 0.3 ? 0.35 : e * 0.3; lean = -0.12 * smooth(0.2, 0.5, k); }      // one eye, then the other, to be sure
    else if (a.act === 'peer') { const on = smooth(0, 0.12, k) * (1 - smooth(0.9, 1, k)); lean = -1.55 * on; a.lookY = (k > 0.5 ? 0.8 : -0.6) * on; a.lookP = 0.55 * on; tilt = k > 0.5 ? 0.5 : -0.35; }       // bends right down for a proper look at you
    else if (a.act === 'peck') { const c = a.actT % 0.31; lean = c < 0.13 ? -1.05 : -0.45; a.lookY = 0; a.lookP = c < 0.13 ? -0.5 : 0; if (c < 0.1 && !a.tok) { a.tok = true; W.call('jay', a, 'peck'); P.recoil(-0.005, rng.range(-0.004, 0.004)); if (seat.nose) G.viewmodel.snort?.(0.12); } if (c > 0.16) a.tok = false; }
    else if (a.act === 'fluff') puff = 1; else glance(a, dt, null, 0, 1.3);
    a.lookR = tilt; a.lean = damp(a.lean, lean, 15, dt); a.puff = damp(a.puff, puff, 7, dt); a.scl[B.body] = 1 + a.puff * 0.1 + sin(W.t * 7) * 0.004; a.flick = damp(a.flick || 0, sin(W.t * 2.3) > 0.93 ? -0.35 : 0, 18, dt);
    a.x = at.x; a.y = y; a.z = at.z; const p = P.pitch; a.pitch = damp(a.pitch, p * -cos(a.yaw), 14, dt); a.roll = damp(a.roll, p * -sin(a.yaw), 14, dt) + (a.puff > 0.05 ? sin(W.t * 45) * 0.12 * a.puff : 0);          // stands up straight whatever your head is doing
  }
  function land(first) {
    if (!first) return; visits++; stay = rng.range(14, 30); api.perched = { kind: 'jay', side: seat.side, nose: !!seat.nose, t: 0 }; G.events.emit('wild:perch', { kind: 'jay', on: true }); P.recoil(-0.012, seat.side * 0.008); W.call('jay', a, 'soft');
  }

  const S = {
    away() {
      a.show = false; if (t < wait || W.night > 0.7) return; t = 0; wait = 1.2; const s = branch(12, 26);
      if (s) { Object.assign(a, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, show: true, spread: 0, air: 0, trip: null }); spot = s; next = rng.range(2, 5); go('sit'); }
      else if (inviting()) { const g = eye.yaw + rng.sign() * rng.range(0.9, 1.3), r = 34, x = eye.x - sin(g) * r, z = eye.z - cos(g) * r; Object.assign(a, { x, z, y: max(T.heightAt(x, z), 0) + 9, yaw: g + PI, v: 7, vy: 0, air: 1, spread: 1, show: true, trip: null }); spot = null; go('come'); }      // no trees: comes in from wherever it was
    },
    sit(dt) {
      settle(a, dt); glance(a, dt, W.you, 0.45); if (spot?.twig !== undefined) { a.scl[B.perch] = 1; a.turn(B.perch, 0, spot.twig - a.yaw); } a.lean = damp(a.lean, 0, 6, dt); a.flick = damp(a.flick || 0, sin(W.t * 2.1 + 1) > 0.94 ? -0.4 : 0, 18, dt); if ((talk -= dt) < 0) { talk = rng.range(9, 22); W.call('jay', a, rng.chance(0.3) ? 'whistle' : 'chack'); }
      if (a.dist > 60 || spot?.tree?.standing === false || W.night > 0.75) { if (!a.seen || a.dist > 85) { go('away'); wait = 2; return; } }
      if (inviting() && t > 0.8 && a.dist < 40) { go('come'); a.vy = 1.6; a.v = 3; return; }
      if (W.away(a) < 3.2 || a.spook || t > next) { a.spook = false; next = rng.range(4, 9); const s = branch(P.still > 1.5 && W.you.here ? 5 : 8, 19); if (s && s.tree !== spot?.tree) flit(s); else t = 0; }
    },
    trip(dt) { if (ride(a, dt)) go('sit'); },
    /** Straight for your face, which is where the antlers are. */
    come(dt) {
      if (!calm() || t > 12) return give(); v.set(0, 0.1, -1).applyQuaternion(G.camera.quaternion); const d = hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z), k = max(1, d - 1.2); fly(a, dt, eye.x + v.x * 1.6, eye.y + v.y * 1.6 + 0.25 + k * 0.05, eye.z + v.z * 1.6, d > 8 ? 8.5 : 5.5, { turn: 4, climb: 4, sink: 5 }); a.beat = max(a.beat, 0.8); if (d > SWAP) return;
      const ahead = cos(wrapPi(atan2(eye.x - a.x, eye.z - a.z) - eye.yaw)); if (ahead < 0.3) { if (t > 8) give(); return; }
      toRoom(); seat = tine(); seatAt(); takeTrip(a, { x: at.x, y: at.y, z: at.z, yaw: facing() }, { speed: 3.6, lift: 0.12 }); go('alight');
    },
    alight(dt) { if (alarmed()) return off(); seatAt(); Object.assign(a.trip.q, [at.x, at.y, at.z]); if (ride(a, dt)) { go('perch'); land(!api.perched); act(seat.nose ? 'stare' : 'idle', 1.1); next = seat.nose ? rng.range(5, 9) : rng.range(3.4, 5.5); if (!seat.nose) a.queue = true; } },
    perch(dt) {
      if (alarmed()) return off(); api.perched.t += dt; api.perched.nose = !!seat.nose; onHead(dt); if (a.queue && a.act === 'idle' && a.actT < 0.1) { a.queue = false; act('peer', 2); W.call('jay', a, 'soft'); }
      if (api.perched.t > stay) return off(true); if (t > next && a.act !== 'peck' && a.actT < 0.15 && P.speed < 1) move(seat.nose ? tine() : nose);
    },
    /** From the antler to the end of your nose, or back. */
    shift(dt) { if (alarmed()) return off(); api.perched.t += dt; seatAt(); Object.assign(a.trip.q, [at.x, at.y, at.z]); if (ride(a, dt)) { go('perch'); act('stare', 2.2); next = seat.nose ? rng.range(5, 10) : rng.range(4, 7); if (seat.nose) { P.recoil(-0.014, 0); W.call('jay', a, 'soft'); } } },
    leaving(dt) { if (!ride(a, dt)) return; toWorld(); a.v = 6; a.vy = 1; const s = branch(12, 26); if (s) flit(s, 7); else go('gone'); },
    gone(dt) { fly(a, dt, a.x - sin(a.yaw) * 30, max(T.heightAt(a.x, a.z), 0) + 12, a.z - cos(a.yaw) * 30, 8); if (t > 3 && (!a.seen || t > 9)) { go('away'); wait = 6; } },
  };
  function give() { const s = branch(9, 20); if (s) flit(s); else go('gone'); }
  function hush() { if (api.perched) { api.perched = null; G.events.emit('wild:perch', { kind: 'jay', on: false }); } Object.assign(a, { puff: 0, lean: 0, act: '', v: 0, trip: null, spook: false }); a.scl[B.body] = 1; }
  /** Up and away over your forehead. */
  function off(bye) { const s = seat.side || rng.sign(); hush(); W.call('jay', a, bye ? 'whistle' : 'squawk'); takeTrip(a, { x: s * 1.9, y: 1.25, z: -3.4 }, { speed: 7, lift: 0.3, kick: 2.6 }); go('leaving'); }
  api.puppet = a; api.where = () => state; return Object.assign(api, {
    update(dt) { t += dt; S[state](dt); const near = state === 'alight' || state === 'perch' || state === 'shift' || state === 'leaving'; if (near || a.seen) poseBird(a, dt); if (near) { room.show(!P.hideRig && G.vm.visible); a.show = false; troupe.write(a); } },
    scare(x, z, r) { const p = api.perched ? P.pos : a; if (hypot(x - p.x, z - p.z) < r * 0.6) a.spook = true; },
    clear() { hush(); room.show(false); a.show = false; go('away'); wait = 3; },
  });
}
