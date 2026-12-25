// The dance. Two very large animals facing each other in the last good light, swaying to a slow jam that only they can hear.
// Beats fall on whole beats of a 84 bpm clock that starts with 'court:start' {cow, bpm, t0}: four to find your places, then fourteen that count.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, lerp, smooth, wrapPi, yawTo } from '../core/math.js';
import { COW } from '../content/moose.js';
import { COWS } from '../ai/moose/lines.js';
import { ground, turnTo } from '../ai/moose/body.js';

const BPM = 84, BEAT = 60 / BPM, INTRO = 4, BEATS = 14, GOOD = 0.17, PERFECT = 0.09, EARLY = 0.3, NEED = 0.6;
const APART = 3.15, SWAY = 0.2, HIP = 0.62, GOLDEN = [16.4, 14.2, 17.5, 18.6];          // metres from your eyes to the middle of her; how far she shifts her weight; where a pirouette pivots; the hour the light is best, by season
/** Which way, beat by beat: -1 left, 1 right. Simple swaying first; later cows expect footwork. */
const STEPS = [
  [-1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1],
  [-1, 1, -1, 1, 1, -1, 1, -1, -1, 1, -1, 1, -1, 1],
  [-1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1, -1, -1, 1],
  [-1, -1, 1, -1, 1, 1, -1, 1, -1, -1, 1, 1, -1, 1],
];

export function create(G, K, shot) {
  const P = G.player, E = G.events, I = G.input, head = new THREE.Vector3(), seen = new THREE.Vector3();
  const hud = { phase: 'intro', name: '', gene: '', beats: [], time: 0, bpm: BPM, interest: 0, need: NEED };
  const C = { cow: null, phase: null, t: 0 }; let yaw = 0, drift = 0, mid = { x: 0, z: 0 }, p0 = {}, c0 = {}, sway = 0, lead = 0, side = 0, held = 0, streak = 0, spin = 0, spun = false, warm = 0, noon = 0, owed = null, leafT = 0, plan = null, closer = 0, last = 24, shown = 0, sunT = 0;

  C.start = (cow) => {
    if (C.cow || P.locked || !P.alive) return false; const R = G.rng, h = yawTo(P.pos.x, P.pos.z, cow.pos.x, cow.pos.z), at = { x: (P.pos.x + cow.pos.x) / 2, z: (P.pos.z + cow.pos.z) / 2 };
    const spot = G.director.clearSpot(at.x, at.z, 16, 6, (x, z) => !G.colliders.query(x, z, 3).length && G.terrain.slopeAt(x, z) < 0.32), ok = !G.colliders.query(spot.x, spot.z, 2.6).length; mid = ok ? spot : at;
    C.cow = cow; C.phase = 'intro'; C.t = 0; yaw = h; drift = 0; sway = lead = side = held = streak = spin = closer = 0; spun = false; leafT = 0; plan = null; p0 = { x: P.pos.x, z: P.pos.z }; c0 = { x: cow.pos.x, z: cow.pos.z, yaw: cow.yaw }; shown = noon = G.env.tod; last = 24;
    const n = clamp(Math.floor(((cow.cow.wants || 10) - 5) / 11), 0, 3), steps = STEPS[n], flip = R.sign(); hud.beats = steps.map((s, i) => ({ t: (INTRO + i) * BEAT, side: s * flip, state: null }));
    Object.assign(hud, { phase: 'intro', name: cow.name, gene: cow.cow.gene || '', time: 0, interest: cow.soft || 0 }); G.hud.court = hud;
    P.endCharge('court'); P.vel.set(0, 0, 0); P.locked = { type: 'court', input: true, look: true, move: true, immune: true, fov: -14, update, camera: shot.camera, bot }; shot.k = 0; shot.roll = 0; seen.copy(cow.pos).y += 1.9;
    cow.set('dance'); cow.look = P.eye; cow.known = G.time + 60; cow.say(COW.hello, { force: true }); E.emit('court:start', { cow, bpm: BPM, t0: G.time }); return true;
  };

  /** A step to one side: from the keys, the stick, or a tap on that half of the screen. */
  C.tap = (s) => { if (C.phase !== 'dance' && C.phase !== 'intro') return; s = Math.sign(s); side = s; held = 0.3; let best = null, bd = 9; for (const b of hud.beats) if (!b.state) { const d = hud.time - b.t; if (d > -EARLY && d < GOOD && Math.abs(d) < bd) { bd = Math.abs(d); best = b; } } if (best) judge(best, s === best.side, bd); };
  function judge(b, hit, off = 1) {
    const cow = C.cow, perfect = hit && off < PERFECT; b.state = hit ? 'hit' : 'miss'; if (hit) { b.perfect = perfect; streak++; hud.interest = Math.min(1, hud.interest + (perfect ? 1.2 : 1) / BEATS); } else streak = 0;
    E.emit('court:beat', { hit, quality: !hit ? 'miss' : perfect ? 'perfect' : 'good', side: b.side, streak }); const n = hud.beats.indexOf(b);
    if (hit) { E.emit('hearts', { x: cow.pos.x, y: cow.pos.y + 2.35 * cow.scale, z: cow.pos.z, n: perfect ? 4 : 2 }); if (n % 5 === 2) cow.say(COW.hit); if (streak >= 5 && !spun && n < 11) { spun = true; spin = 1; } }
    else { shot.jolt(0.8); cow.flat = 0.5; if (n % 3 !== 2) cow.say(COW.miss); }
  }

  let was = 0;
  function update(dt) {
    const cow = C.cow; if (!cow || dt <= 0) return; C.t += dt; hud.time += dt; const R = G.rng, t = hud.time, first = INTRO * BEAT; shot.tick(dt, 1, 1.1);
    const x = Math.abs(I.move.x) > 0.5 ? Math.sign(I.move.x) : 0; if (x && x !== was) C.tap(x); if (!x || x !== was) was = Math.abs(I.move.x) < 0.35 ? 0 : x || was;
    if (C.phase === 'intro' && t > first - EARLY) { C.phase = hud.phase = 'dance'; C.t = 0; } if (C.phase === 'dance') { for (const b of hud.beats) if (!b.state && t > b.t + GOOD) judge(b, false); if (t > (INTRO + BEATS - 1) * BEAT + 0.55) end(); }

    // where everybody's feet are. She leads: her sway arrives at its far side exactly on the beat
    const i = hud.beats.findIndex((b) => b.t > t), nxt = hud.beats[i], prev = hud.beats[i - 1]; const to = i < 0 ? 0 : nxt.side, from = prev ? prev.side : 0, k = nxt ? smooth(nxt.t - BEAT * 0.8, nxt.t, t) : 1; lead = C.phase === 'dance' || C.phase === 'intro' ? (from === to && prev ? to * (1 - 0.55 * Math.sin(Math.PI * k)) : lerp(from, to, k)) : damp(lead, 0, 4, dt);
    held -= dt; if (held < 0) side = 0; sway = damp(sway, side, side ? 11 : 3.2, dt); const place = smooth(0, first * 0.9, t); closer = damp(closer, C.phase === 'won' ? 0.62 : 0, 2.2, dt);
    // the pair goes slowly round until the low sun is on her cheek: over your shoulder, but not so straight that you stand in her light
    const sun = G.env.sunDir, back = wrapPi(Math.atan2(sun.x, sun.z) - yaw), off = back - 0.95 * (Math.sign(back) || 1), way = Math.sign(off) * Math.min(1, Math.abs(off) * 3); drift = damp(drift, C.phase === 'intro' ? way * 0.42 : way * (0.13 + 0.05 * hud.interest), 1.4, dt); yaw = wrapPi(yaw + drift * dt);
    const fx = fwdX(yaw), fz = fwdZ(yaw), rx = -fz, rz = fx, half = APART / 2 - closer / 2, bob = 0.05 * Math.abs(Math.sin((t / BEAT) * Math.PI));
    const px = mid.x - fx * half + rx * sway * 0.3, pz = mid.z - fz * half + rz * sway * 0.3, sc = cow.scale, reach = half + (sc - 1) * 1.6, cx = mid.x + fx * reach + rx * lead * SWAY, cz = mid.z + fz * reach + rz * lead * SWAY; const ox = cow.pos.x, oz = cow.pos.z;
    P.pos.x = lerp(p0.x, px, place); P.pos.z = lerp(p0.z, pz, place); cow.pos.x = lerp(c0.x, cx, place); cow.pos.z = lerp(c0.z, cz, place); ground(G, cow, dt); P.yaw = wrapPi(yawTo(P.pos.x, P.pos.z, cow.pos.x, cow.pos.z)); P.pitch = 0; P.vel.set(0, 0, 0);
    // her
    const v = Math.hypot(cow.pos.x - ox, cow.pos.z - oz) / dt, face = yaw + Math.PI; cow.speed = damp(cow.speed, place < 0.98 ? Math.min(v, 2) : 0, 8, dt); cow.act = place < 0.98 ? 'go' : 'idle'; cow.flat = Math.max(0, (cow.flat || 0) - dt);
    if (spin > 0) {                                                          // a pirouette, on the hind legs
      spin = Math.max(0, spin - dt / 1.5); const u = 1 - spin, w = wrapPi(face + smooth(0.08, 0.86, u) * Math.PI * 2); cow.act = 'rear'; cow.turn = 0; cow.yaw = w; const k = HIP * sc * smooth(0, 0.1, u) * (1 - smooth(0.88, 1, u)); cow.pos.x += (fwdX(w) - fwdX(face)) * k; cow.pos.z += (fwdZ(w) - fwdZ(face)) * k;
    } else if (C.phase !== 'lost') turnTo(cow, face + lead * 0.2, 3.2, dt);
    cow.tilt = spin > 0 ? 0 : -lead * 0.13 * place; cow.alert = 0.5 + 0.5 * hud.interest; cow.look = spin > 0 ? null : P.eye; cow.nod = (cow.flat > 0 ? 0.4 : 0.09 * Math.sin((t / BEAT) * Math.PI * 2)) - (C.phase === 'won' ? 0.12 : 0);

    // the picture: her face, close, with the valley going round behind it
    const y = P.pos.y + 2.02 * P.scale - bob - 0.18 * closer; if (!G.noRender && cow.model.headWorld) cow.model.headWorld(head); else head.set(cow.pos.x - fx * 1.5 * sc, cow.pos.y + 1.9 * sc, cow.pos.z - fz * 1.5 * sc); if (spin > 0) head.set(cow.pos.x, cow.pos.y + 1.8 * sc, cow.pos.z);
    seen.x = damp(seen.x, head.x, 5, dt); seen.y = damp(seen.y, head.y, 5, dt); seen.z = damp(seen.z, head.z, 5, dt); shot.pos.set(P.pos.x, y, P.pos.z); shot.look.copy(seen); shot.look.y -= 0.08; shot.roll = damp(shot.roll, -sway * 0.055, 6, dt);
    if ((leafT -= dt) < 0) { leafT = 0.3; const s = G.env.season, a = R.range(0, 6.28), r = R.range(0.5, 4); if (s !== 1) G.fx.burst({ x: mid.x + Math.cos(a) * r, y: P.pos.y + 4.6, z: mid.z + Math.sin(a) * r, n: 2, kind: s === 0 ? 'leaf' : 'flake', color: s === 0 ? [0.8, R.range(0.35, 0.6), 0.06] : [1, 0.85, 0.9], size: 0.09, speed: 0.4, life: 5, gravity: -0.35, flutter: 1 }); }
    if (C.phase === 'won' && C.t > 1.7) { pay(); finish(0.9); } else if (C.phase === 'lost' && C.t > 1.4) finish(0.7);
  }
  function end() {
    const cow = C.cow, love = clamp(hud.interest); C.t = 0; if (love >= NEED) { C.phase = hud.phase = 'won'; owed = { cow, love }; cow.say(COW.win, { force: true }); E.emit('hearts', { x: cow.pos.x, y: cow.pos.y + 2.2, z: cow.pos.z, n: 14 }); E.emit('court:win', { cow, love }); }
    else { C.phase = hud.phase = 'lost'; cow.soft = Math.min(0.3, (cow.soft || 0) + 0.12); cow.say(COW.lose, { force: true }); E.emit('court:lose', { cow, love }); cow.look = null; cow.sulk = G.time + 25; cow.goal.x = cow.pos.x + fwdX(yaw) * 16; cow.goal.z = cow.pos.z + fwdZ(yaw) * 16; }
  }
  /** She moves in. */
  const pay = () => { if (!owed) return; const { cow, love } = owed; owed = null; if (cow.removed) return; cow.follow = cow.family = true; E.emit('family:join', { cow, love }); };
  function finish(secs) { const cow = C.cow, won = cow.family; C.cow = C.phase = null; G.hud.court = null; cow.look = null; cow.nod = cow.tilt = 0; if (won) cow.set('herd'); else if (cow.state === 'dance') cow.set('sulk', 25); if (P.locked?.type === 'court') shot.leave(secs); }

  /** Somebody let off a gun in the middle of it. Nobody won, nobody lost, and she knows exactly who it was. */
  E.on('bullet:fire', (b) => {
    const cow = C.cow, h = b.by; if (!cow || C.phase === 'won' || !h?.pos || h.kind !== 'hunter' || Math.hypot(h.pos.x - cow.pos.x, h.pos.z - cow.pos.z) > 95) return;
    cow.soft = Math.min(0.35, (cow.soft || 0) + 0.15); C.cow = C.phase = null; G.hud.court = null; shot.leave(0.45); E.emit('court:draw', { cow, by: h }); G.shake(0.4, 0.3); cow.nod = cow.tilt = 0; cow.set('scold', 0.9); cow.look = h.pos; cow.say(COWS.ruined, { force: true, fill: { name: String(h.name || 'you').split(' ')[0] } }); K.later(0.8, () => cow.rage(h), cow);
  });

  /** The test bot dances like a person of its skill: late, early, and now and then the wrong hoof. */
  function bot(input, skill) {
    input.move.x = input.move.y = 0; const i = hud.beats.findIndex((b) => !b.state), b = hud.beats[i]; if (!b) return; const R = G.rng; if (plan?.i !== i) plan = { i, at: b.t + R.gauss() * lerp(0.26, 0.05, skill), side: R.chance((1 - skill) * 0.2) ? -b.side : b.side, skip: R.chance((1 - skill) * 0.28) }; if (!plan.skip && hud.time >= plan.at && hud.time < plan.at + 0.2) input.move.x = plan.side;
  }
  /** Does the sun get here, past the hills and the treetops? */
  function sunny(x, y, z, L) { const T = G.terrain; if (T.raycast(x, y, z, L.x, L.y, L.z, 460) >= 0) return false; let crowns = 0; for (let d = 8; d < 136; d += 8) { const X = x + L.x * d, Z = z + L.z * d; if (y + L.y * d < T.heightAt(X, Z) + 15) crowns += T.forestAt(X, Z); } return crowns < 0.4; }
  /** Time goes soft around them: on toward golden hour, but only while there is still sun on her. Called after the director has set the clock. */
  C.update = (dt) => {
    if (C.cow && (!P.alive || C.cow.removed || P.locked?.type !== 'court')) { const cow = C.cow;          // she is gone, you are gone, or something else has hold of you
      pay(); C.cow = C.phase = null; G.hud.court = null; if (!cow.removed) cow.next(); if (P.locked?.type === 'court') P.locked = null; } warm = clamp(warm + (C.cow ? dt / 3 : -dt / 4)); if (warm <= 0) { last = 24; return; }
    const now = G.director.day ? G.env.tod : noon, best = Math.min(last, GOLDEN[clamp(G.env.season, 0, 3)]), at = C.cow?.pos; if (now < 9 || now >= best) return void (G.env.tod = now); const tod = lerp(now, best, smooth(0, 1, warm));
    if (at && last === 24 && (sunT -= dt) < 0) { sunT = 0.2; if (warm > 0.1 && !sunny(at.x, at.y + 1.6, at.z, G.env.sunDir)) last = Math.max(now, shown - 0.4); } G.env.tod = shown = shown > tod && C.cow ? Math.max(tod, shown - dt * 0.6) : tod;
  };
  C.clear = () => { const cow = C.cow; pay(); C.cow = C.phase = null; G.hud.court = null; warm = 0; if (P.locked?.type === 'court') P.locked = null; if (cow && !cow.removed) cow.next(); };
  return C;
}
