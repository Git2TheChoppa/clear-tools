// Antlers locked: the wrestling match as you see it. wrestle.js keeps the score, this file moves two animals and a camera.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, wrapPi } from '../../core/math.js';
import { createWrestle, createWrestler } from './wrestle.js';
import { ground } from './body.js';

const FACE = 1;                          // metres from where you stand to his forehead
const VIEW = { side: 0.25, low: 0.4, floor: 0.55, angle: 0.34, fov: -32 };   // your eyes, seen from his forehead: under the brow tines of even the biggest rack, on a long lens, looking up at him

export function createLock(G, K, shot) {
  const P = G.player, E = G.events, I = G.input, head = new THREE.Vector3(), seenAt = new THREE.Vector3(), inp = { push: false, brace: false, lean: 0, shove: false };
  const L = { a: null, W: null, yaw: 0, aim: 0, x: 0, z: 0, slide: 0, gap: 2.4, near: 0, lat: 0, t: 0, jerk: 0, side: 1, cross: 1, dig: 0, lean: 0, high: 0 }; let done = null, hands = null, handsSkill = 0;

  /** Which way round the two of you should end up: sun on his face, over your shoulder but not in your shadow, and him not standing in a dip. */
  function best(x, z, gap) {
    const T = G.terrain, y = T.heightAt(x, z), sun = Math.atan2(G.env.sunDir.x, G.env.sunDir.z); let top = -9, h = L.yaw;
    for (let i = 0; i < 24; i++) { const w = L.yaw + (i / 12) * Math.PI, up = T.heightAt(x + fwdX(w) * gap, z + fwdZ(w) * gap) - y, v = 0.6 * Math.cos(Math.abs(wrapPi(w - sun)) - 0.8) + 2.6 * clamp(up, -0.6, 0.12) - 2 * Math.max(0, up - 0.35) - 0.1 * Math.abs(wrapPi(w - L.yaw)); if (v > top) { top = v; h = w; } }
    return h;
  }
  L.start = (a, { edge, ratio, habit, onEnd }) => {
    Object.assign(L, { a, t: 0, slide: 0, jerk: 0, lat: 0, dig: 0, lean: 0, high: 0, yaw: Math.atan2(-(a.pos.x - P.pos.x), -(a.pos.z - P.pos.z)), x: P.pos.x, z: P.pos.z, side: G.rng.sign() }); const d0 = Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z); L.gap = Math.max(2.2, d0); L.near = L.gap - d0; L.cross = L.side; L.aim = best(L.x, L.z, L.gap);
    L.W = createWrestle({ rng: G.rng, level: a.rival.level || 1, ratio, habit, edge, stamina: Math.max(0.55, P.stamina / P.maxStamina) }); L.from = L.W.push; done = onEnd; hands = null; a.yaw = L.yaw + Math.PI; a.speed = a.turn = 0; head.set(0, 0, 0);
    P.locked = { type: 'lock', input: true, look: true, move: true, immune: true, fov: VIEW.fov, update, camera: shot.camera, bot };
  };
  L.stop = () => { L.a = L.W = null; };

  function update(dt) {
    const { a, W } = L; if (!W || dt <= 0) return; L.t += dt; shot.tick(dt, 1, 0.32);
    inp.push = I.move.y > 0.2; inp.brace = I.down('sneak') || I.move.y < -0.2; inp.lean = I.move.x; inp.shove = I.pressed('attack'); W.step(dt, inp, hear); if (L.W !== W) return;       // it may just have ended
    const s = W.surge, tell = W.tellT >= 0, open = W.opening > 0;

    // the ground: whoever pushes harder moves both; the pair wheels round as it twists, and on the whole to where it looks best
    const was = L.slide; L.slide = damp(L.slide, (W.push - L.from) * 4.4, 9, dt); L.yaw += (W.twist * 0.09 + W.balance * 0.16 + clamp(wrapPi(L.aim - L.yaw) * 1.5, -1, 1) * (0.22 + 0.9 * Math.exp(-L.t * 1.2))) * dt; const fx = fwdX(L.yaw), fz = fwdZ(L.yaw), d = L.slide - was; L.x += fx * d; L.z += fz * d;
    // where his forehead really is decides how close the two of you stand
    const seen = !G.noRender && a.model.headWorld; if (seen) { a.model.headWorld(head); const hx = head.x - P.pos.x, hz = head.z - P.pos.z, k = Math.min(1, dt * 9); L.gap = clamp(L.gap + clamp(FACE - (hx * fx + hz * fz), -0.5, 0.5) * k, 1.7, 4); L.lat = clamp(L.lat - clamp(hx * -fz + hz * fx, -0.5, 0.5) * k, -1.2, 1.2); } else L.gap = damp(L.gap, 1.4 + 1.3 * a.scale, 8, dt);
    // he rears back before a shove and comes through with it
    L.jerk = damp(L.jerk, tell ? 0.2 * s : W.surge >= 1 ? -0.12 : open ? 0.1 : 0, tell ? 7 : 16, dt); L.near = damp(L.near, 0, 9, dt); const gap = L.gap + L.jerk - L.near;   // he may come in closer than that: ease him back
    P.pos.x = L.x; P.pos.z = L.z; if (G.colliders.resolve(P.pos, P.radius * 0.8)) { L.x = P.pos.x; L.z = P.pos.z; } a.pos.x = L.x + fx * gap - fz * L.lat; a.pos.z = L.z + fz * gap + fx * L.lat; if (G.colliders.resolve(a.pos, a.radius * 0.6)) { L.x = P.pos.x = a.pos.x - fx * gap + fz * L.lat; L.z = P.pos.z = a.pos.z - fz * gap - fx * L.lat; }
    L.cross = damp(L.cross, L.side, 3.2, dt); ground(G, a, dt); a.yaw = L.yaw + Math.PI - VIEW.angle * L.cross; a.speed = -d / dt; a.push = clamp(-W.push + (tell ? -0.3 * s : 0) + (s >= 1 ? 0.6 : 0), -1, 1); a.tilt = -W.balance * 0.3 + (open ? 0.22 * L.side : 0);
    // chin down behind the tines before he comes; head thrown up, eye wide, when his hooves go
    a.nod = tell ? -0.2 * s : open ? 0.3 : 0.06; a.rock = tell ? 0.07 * s : s >= 1 ? -0.07 : open ? 0.13 : 0.03;
    P.yaw = L.yaw; P.pitch = 0; P.vel.set(0, 0, 0); P.windup = 0.6; P.stamina = W.stamina * P.maxStamina;

    // the view is your own, forehead to forehead, crossed a little so that one of his eyes looks straight into yours. It stays with you, so you see him rear back and come
    if (!seen) head.set(P.pos.x + fx * FACE, a.pos.y + 1.15 * a.scale, P.pos.z + fz * FACE); const k = a.scale, o = VIEW.side * k * L.cross; L.lean = damp(L.lean, inp.push && !W.braced ? 0.04 : -0.07, 8, dt); if (!L.high) { L.high = head.y; seenAt.copy(head); } L.high = damp(L.high, head.y, 5, dt); seenAt.x = damp(seenAt.x, head.x, 11, dt); seenAt.y = damp(seenAt.y, head.y, 7, dt); seenAt.z = damp(seenAt.z, head.z, 11, dt);
    const x = P.pos.x + fx * L.lean - fz * o, z = P.pos.z + fz * L.lean + fx * o; shot.pos.set(x, Math.max(G.terrain.heightAt(x, z) + VIEW.floor, L.high - VIEW.low * k - 0.05 * W.braced + Math.sin(L.t * 5.2) * 0.01), z); shot.look.set(seenAt.x - fz * 0.05 * L.cross * k, seenAt.y - 0.12 * k, seenAt.z + fx * 0.05 * L.cross * k);
    shot.roll = damp(shot.roll, -W.balance * 0.34 - W.twist * 0.05, 9, dt); shot.shake = Math.max(shot.shake, 0.07 + (tell ? 0.26 * s : 0) + (inp.push ? 0.06 : 0));
    // hooves digging in
    if ((L.dig -= dt) <= 0) { L.dig = 0.34; const b = W.push > 0 ? 1 : -1; K.dust(P.pos.x - fx * 1.6, P.pos.z - fz * 1.6, inp.push ? 4 : 2, 0.6, 1.5); K.dust(a.pos.x + fx * 1.0 * b, a.pos.z + fz * 1.0 * b, 4, 0.6, 1.5); if (tell || G.rng.chance(0.4)) K.steam(a, 5, 1.1); }
  }

  const at = (k) => ({ strength: k, x: P.pos.x + fwdX(L.yaw) * 0.8, y: P.pos.y + 1.7, z: P.pos.z + fwdZ(L.yaw) * 0.8 });
  function hear(name, v) {
    const { a, W } = L, says = a.habit.says || {}; switch (name) {
      case 'tell': a.voice('snort'); E.emit('fight:tell', { rival: a, dur: v }); K.steam(a, 8, 1.3); break;
      case 'again': a.talk(says.twice); break;
      case 'feint': a.talk(says.feint || ['Heh.']); break;
      case 'surge': E.emit('fight:shove', { by: a }); shot.jolt(1.5); G.hitstop(40); a.voice('grunt'); if (says.surge) a.talk(says.surge, { force: true }); K.dust(P.pos.x, P.pos.z, 10, 0.8, 2.2); break;
      case 'lean': E.emit('fight:shove', { by: a }); shot.jolt(0.8); if (says.lean) a.talk(says.lean); break;
      case 'block': { E.emit('fight:clash', at(0.4)); shot.jolt(0.9); const p = at(0); K.chips(p.x, p.y, p.z, 5); break; }
      case 'open': E.emit('fight:open', { rival: a }); L.side = -L.side; G.slowmo(0.55, 0.16, 0.3); break;
      case 'shove': { E.emit('fight:shove', { by: P }); shot.jolt(1.3); P.recoil(0.05); G.hitstop(75); G.slowmo(0.3, 0.16, 0.4); G.viewmodel.impact?.(0.8); const p = at(0); K.chips(p.x, p.y, p.z, 14); K.dust(a.pos.x, a.pos.z, 12, 0.9, 2.6); break; }
      case 'whiff': shot.jolt(0.35); break;
      case 'slip': E.emit('fight:slip', { side: v }); shot.jolt(1); K.dust(P.pos.x, P.pos.z, 8, 0.7, 2); break;
      case 'rally': a.anger = 1; a.voice('grunt'); break;
      case 'end': { const f = done; L.W = null; f(v, W); break; }
    }
  }
  /** The test bot plays this like a person of its skill. */
  function bot(input, skill) {
    if (!L.W) return; if (!hands || handsSkill !== skill) { hands = createWrestler(G.rng, skill); handsSkill = skill; } const o = hands(L.W, G.rdt);
    input.move.x = o.lean; input.move.y = o.push ? 1 : o.brace ? -1 : 0; if (o.shove) { input.release('attack', 'bot'); input.press('attack', 'bot'); } else input.release('attack', 'bot');
  }
  return L;
}
