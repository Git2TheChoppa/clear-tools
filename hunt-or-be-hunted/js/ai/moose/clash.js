// Antlers locked. The verb is the one you already know from the charge: hold to lean in, let go to heave. The moment to let go is when he gasps for air.
// Or step aside while he is leaning on you, and let him fall on his nose: once in a fight, he learns. Who is winning is not a bar on the screen: it is how high your head is over his.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, wrapPi, yawTo } from '../../core/math.js';
import { ground } from './body.js';

const LOAD = 0.5, LONGEST = 2.6, START = 0.4, LEAN = 0.45, V = new THREE.Vector3(), DEG = Math.PI / 180;
/** How you compare: 1 = as strong as he is. */
export const against = (mine, his) => clamp(Math.pow(mine / his, 0.8), 0.6, 1.4);

/** onFree() is called when you may move again. */
export function createClash(G, K, gaze, onFree) {
  const P = G.player, I = G.input, E = G.events;
  const C = { a: null, t: 0, ground: 0, load: 0, gasp: 0, r: 1, done: true, count: 0, tricked: false };
  let end = null, yaw = 0, x = 0, z = 0, slide = 0, held = false, jerk = 0, dig = 0, last = 0, side = 1, sank = 0, gap = 2.5, beat = 0, lens = 0, wish = false, used = false;

  /** r: how strong you are against him. drive: ground a second he wins while he leans. edge: who starts ahead. onEnd(v, how): v 1 yours, -1 his, 2 he fell past you, 0 you parted. */
  C.start = (a, { r, drive, period, edge, onEnd }) => {
    held = I.down('attack'); Object.assign(C, { a, t: 0, ground: clamp(edge, -0.4, 0.45), r, drive, period, load: held ? Math.max(0.6, P.windup) : 0, gasp: 1, done: false }); C.count++; end = onEnd; beat = -START; jerk = slide = dig = last = sank = 0; wish = used = false;
    P.endCharge('clash'); P.winding = false; P.windup = 0; P.vel.set(0, 0, 0); yaw = yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z); side = Math.sign(wrapPi(P.yaw - yaw)) || 1; gap = 1.28 * a.scale + 1.18; x = P.pos.x; z = P.pos.z; lens = C.ground;
    P.locked = { type: 'lock', input: true, look: true, move: true, immune: true, update: step }; a.set('lock'); a.push = 0;
  };
  const stop = (v, how) => { if (C.done) return; const f = end; C.stop(); f?.(v, how); };
  C.stop = () => { end = null; C.a = null; C.done = true; C.load = C.gasp = 0; gaze.lean({ x: 0, y: 0, z: 0, pitch: 0, roll: 0 }); if (P.locked?.type === 'lock') { P.locked = null; onFree?.(); } };
  /** Everything you have, now. */
  function heave(w) {
    const a = C.a, good = C.gasp > 0; C.ground += 0.5 * C.r * w * (good ? 1 : 0.4); C.load = 0; jerk = w * (good ? 1 : 0.5); slide += 0.9 * w * (good ? 1 : 0.45); last = C.t; E.emit('fight:heave', { rival: a, k: w, good }); K.dust(P.pos.x, P.pos.z, 4 + 6 * w, 0.6, 2);
    if (w > 0.45) { gaze.jolt({ back: -0.3 * w, lens: w > 0.8 ? -5 : 0, secs: 0.3 }); if (w > 0.8) G.hitstop(40); G.viewmodel?.impact?.(0.5 * w); K.dust(a.pos.x - fwdX(a.yaw) * 1.4, a.pos.z - fwdZ(a.yaw) * 1.4, 3 + 5 * w, 0.6, 1.8); }
  }
  /** Runs as the scene that holds you, before he does. */
  function step(dt) {
    const a = C.a; if (!a || C.done) return; C.t += dt; beat += dt; const real = dt / Math.max(0.02, G.rate || 1);
    // he works in breaths: leans for a bit less than half of the time, then has to breathe
    const was = C.gasp > 0, u = beat < 0 ? 0.9 : (beat % C.period) / C.period, lean = u < LEAN; if (was && lean && I.down('attack') && C.load > 0.3) heave(Math.min(C.load, 0.5));          // somebody who never lets go finds out what letting go does
    C.gasp = lean ? 0 : 1; if (!was && !lean) { E.emit('fight:gasp', { rival: a }); K.steam(a, 6, 1.1); } if (was && lean) { E.emit('rival:grunt', { x: a.pos.x, y: a.pos.y + 1.4, z: a.pos.z, actor: a }); K.steam(a, 4, 0.8); }
    const down = I.down('attack'); if (down) C.load = Math.min(1, C.load + real / LOAD); if ((held && !down) || (I.pressed('attack') && !down)) heave(Math.max(0.15, C.load)); held = down;
    // stepping aside: he falls on his nose if he is leaning and has not seen it before. While he breathes it is only a stumble. With somebody far too heavy the press waits for his next lean
    if (I.pressed('jump') && C.t > 0.25 && !used) wish = true; if (wish) { if (lean) { const falls = !C.tricked || a.habit.sits; C.tricked = true; return stop(falls ? 2 : 0, 'aside'); } if (C.r >= 0.8) { wish = false; used = true; C.ground -= 0.35; slide -= 0.4; gaze.jolt({ pitch: -0.05, roll: 0.05 * side, secs: 0.4 }); E.emit('fight:stumble', { rival: a }); } }
    if (lean) { const push = (C.drive / C.r) * (down ? 0.5 : 1) * dt; C.ground -= push; slide -= push * 0.55; }
    if (C.ground >= 1) return stop(1, 'clean'); if (C.ground <= -1) return stop(-1, 'clean'); if (C.t > LONGEST && (C.t - last > 0.2 || C.t > LONGEST + 0.4)) return stop(C.ground >= 0 ? 1 : -1, 'time');
    // two animals and the ground between them
    const move = clamp(slide, -3.2 * dt, 4.2 * dt); slide -= move; x += fwdX(yaw) * move; z += fwdZ(yaw) * move; V.set(x, 0, z); if (G.colliders.resolve(V, 0.72)) { x = V.x; z = V.z; } sank = damp(sank, down ? 1 : 0, 6, real); jerk = damp(jerk, 0, 7, real); const push = lean ? 0.75 : -0.35 - 0.5 * jerk;
    P.pos.x = x; P.pos.z = z; P.pos.y = damp(P.pos.y, Math.max(G.terrain.heightAt(x, z), G.terrain.waterHeightAt(x, z) - 1.72), 14, dt); P.vel.set(0, 0, 0); P.speed = Math.abs(move) / Math.max(1e-3, dt); a.pos.x = x + fwdX(yaw) * (gap + 0.06 * Math.sin(C.t * 21) * (lean ? 1 : 0.3)); a.pos.z = z + fwdZ(yaw) * gap; a.yaw = wrapPi(yaw + Math.PI + 0.05 * Math.sin(C.t * 3.1)); ground(G, a, dt); a.speed = 0; a.push = damp(a.push, push, 12, dt); a.rock = 0.12 * jerk; a.gasping = damp(a.gasping || 0, lean ? 0 : 1, 14, dt);
    if (Math.abs(move) > 0.004 && (dig -= dt) < 0) { dig = 0.09; const back = move > 0 ? a : null, bx = back ? a.pos.x : P.pos.x, bz = back ? a.pos.z : P.pos.z; K.dust(bx, bz, 3, 0.5, 1.4); G.ground.mark?.(bx - fwdZ(yaw) * 0.3, bz + fwdX(yaw) * 0.3, yaw, 'hoof'); }
    // your head: beside his forehead, so that you see an eye, both palms and his back. The higher it is, the better it is going. An upright phone is too narrow for that: there you look him in the face
    lens = damp(lens, clamp(C.ground, -1, 1), 5, real); const up = lens > 0 ? 0.25 * lens : 0.3 * lens, tip = -7 * DEG, k = clamp((G.camera.aspect - 0.45) / 0.9);
    P.yaw = wrapPi(P.yaw + wrapPi(yaw - side * (0.02 + 0.15 * k) - P.yaw) * (1 - Math.exp(-9 * real))); P.pitch = damp(P.pitch, tip, 7, real); gaze.lean({ x: side * (0.13 + 0.23 * k), y: -0.11 + up - 0.08 * sank, z: 0.1 * sank + 0.12 * jerk - 0.5 * (1 - k), pitch: 0, roll: -side * 0.03 });
  }
  return C;
}
