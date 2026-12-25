// Arriving at a cow. Too fast: what a pair of hind hooves looks like from the front, then the meadow, then a good deal of sky. Nearly too fast: what brakes are for.
import * as THREE from 'three';
import { clamp, damp, fwdX, fwdZ, lerp, smooth, wrapPi } from '../core/math.js';
import { heading, dist } from '../ai/moose/body.js';

const LANE = { r: 0.7, skip: (it) => it.soft || (it.kind === 'tree' && it.r < 0.08) }, WAYS = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3], NOSES = 3.3;    // directions to be kicked in, best first; metres between the middles of two moose who have just met

export function create(G, K) {
  const P = G.player, E = G.events, calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), HEAD = new THREE.Vector3(), X = {}; let pressed = false;
  for (const e of ['attack', 'jump', 'use', 'kick', 'bellow']) E.on('input:' + e, () => { pressed = true; });
  const realTime = (dt) => dt / Math.max(0.02, G.rate || 1), ground = () => Math.max(G.terrain.heightAt(P.pos.x, P.pos.z), G.terrain.waterHeightAt(P.pos.x, P.pos.z) - 0.5);
  /** How far one can fly that way before there is something in it. */
  function lane(x, z, yaw, far) { const bx = fwdX(yaw), bz = fwdZ(yaw), hit = G.colliders.raycast(x, P.pos.y + 1.1, z, bx, 0, bz, far + 1.5, LANE); let d = hit ? hit.t - 1.2 : far; for (let s = 2; s <= d; s += 2) { const X1 = x + bx * s, Z1 = z + bz * s; if (Math.hypot(X1, Z1) > 440 || G.terrain.heightAt(X1, Z1) - P.pos.y > 1 + s * 0.35 || (s > d - 2.5 && G.terrain.waterDepthAt(X1, Z1) > 1.2)) return s - 2; } return d; }

  /** Both hind hooves. far: metres. feet: he has done this before and lands standing. lines: what she has to say about it. then: you are up again, on your feet (true) or nose to nose with her (false). */
  X.fly = (a, { far = 14, feet = false, lines = null, first = false, then = null } = {}) => {
    if (calm?.matches) { far = Math.min(far, 4); feet = true; } const h = heading(P, a), way = WAYS.map((w) => ({ w, d: lane(P.pos.x, P.pos.z, wrapPi(h + Math.PI + w), far) })).sort((p, q) => q.d - Math.abs(q.w) * 3 - (p.d - Math.abs(p.w) * 3))[0], back = wrapPi(h + Math.PI + way.w), bx = fwdX(back), bz = fwdZ(back), x0 = P.pos.x, z0 = P.pos.z, y0 = P.pos.y;
    far = clamp(way.d, 3, far) * G.rng.range(0.93, 1); const T1 = 0.55 + far * 0.052, top = 0.9 + far * 0.125, roll = G.rng.sign() * (feet ? 0.08 : 0.24); let t = 0, down = false, eyes = 0, spin = 0, over = false, said = false, slid = 0;
    P.endCharge('court'); P.winding = false; P.windup = 0; P.vel.set(0, 0, 0); P.stun = 0; P.thrown = true; P.yaw = h; G.hitstop(110); P.addShake(1.1, 0.5); P.recoil(-0.2); K.dust(x0, z0, 20, 1.1, 3); E.emit('you:flew', { by: a, far }); a.look = null;
    const L = (P.locked = { type: 'flown', input: true, look: true, move: true, immune: true, camera(cam) { cam.position.y += (Math.max(ground() + 0.72, P.pos.y + 0.72) - cam.position.y) * eyes; cam.rotateZ(spin); },
      update(dt) {
        t += realTime(dt); const k = clamp((t - 0.05) / T1), e = 1 - (1 - k) ** 1.2; P.vel.set(0, 0, 0); P.vy = 0;
        if (!down) {
          P.pos.x = x0 + bx * far * e; P.pos.z = z0 + bz * far * e; const floor = ground(); P.pos.y = Math.max(floor, lerp(y0, floor, k) + 4 * top * k * (1 - k)); spin = roll * Math.sin(k * Math.PI * (feet ? 1 : 1.6)); P.yaw = heading(P, a);
          const d = Math.max(1.5, dist(P, a)), at = Math.atan2(a.pos.y + 1.1 * a.scale - P.eye.y, d) + 0.1, sky = feet ? 0 : smooth(0.66, 1, k); P.pitch = lerp(clamp(at, -0.9, 0.5), 1.3, sky); eyes = feet ? 0 : smooth(0.6, 1, k);
          if (k >= 1) { down = true; K.dust(P.pos.x, P.pos.z, feet ? 16 : 26, 1.3, 2.6); G.shake(feet ? 0.5 : 0.8, 0.35); G.veg.press?.(P.pos.x, P.pos.z, 1.8, 60); E.emit('you:floor', { metres: far, by: a, feet }); if (feet) P.recoil(-0.14); }
          return;
        }
        const s = t - T1 - 0.05;
        if (feet) { spin = damp(spin, 0, 9, dt); slid = Math.min(1, s / 0.4); P.pos.x = x0 + bx * (far + 1.4 * (1 - (1 - slid) ** 2)); P.pos.z = z0 + bz * (far + 1.4 * (1 - (1 - slid) ** 2)); P.pos.y = ground(); P.pitch = damp(P.pitch, 0.02, 7, dt); P.yaw = heading(P, a); if (slid >= 1) { up(); E.emit('you:up', { by: a }); if (lines) a.say(lines, { force: true, far: 200 }); a.next(); then?.(true); } return; }
        // on your back: sky, and then a face, the wrong way up
        spin = damp(spin, 0, 5, dt); if (s > 0.45 && !over) { over = true; a.set('over', 30); a.speed = 0; pressed = false; }
        if (over) {
          const u = smooth(0.5, 1.25, s), sc = a.scale; let reach = 1.75 * sc; if (!G.noRender && a.model.headWorld) { a.model.headWorld(HEAD); reach = clamp((HEAD.x - a.pos.x) * fwdX(a.yaw) + (HEAD.z - a.pos.z) * fwdZ(a.yaw), 0.9 * sc, 2.2 * sc); } const off = reach + lerp(3.2, 0.3, u); P.yaw = wrapPi(back + Math.PI);
          a.pos.x = P.pos.x + bx * off; a.pos.z = P.pos.z + bz * off; a.pos.y = G.terrain.heightAt(a.pos.x, a.pos.z); a.yaw = wrapPi(back + Math.PI); a.nod = -0.25 - 0.45 * u; a.look = null; a.act = 'idle'; a.alert = 0.5; P.pitch = 1.3 + 0.14 * u + 0.012 * Math.sin(s * 2.1);
          if (s > 1.35 && !said) { said = true; pressed = false; if (lines) a.say(lines, { force: true, far: 200 }); } if (s > 2 && (pressed || s > (first ? 4 : 3.2))) stand(a, back, then);
        }
      } }); void L;
  };
  function up() { P.thrown = false; P.locked = null; P.pos.y = G.terrain.heightAt(P.pos.x, P.pos.z); P.grounded = true; P.vy = 0; }
  /** One blink later you are on your feet and she is in front of you. */
  function stand(a, back, then) { G.hud.blink = true; up(); P.pitch = 0; P.yaw = wrapPi(back + Math.PI); a.pos.x = P.pos.x - fwdX(back) * NOSES; a.pos.z = P.pos.z - fwdZ(back) * NOSES; a.pos.y = G.terrain.heightAt(a.pos.x, a.pos.z); a.yaw = back; a.nod = 0; a.next(); E.emit('you:up', { by: a }); then?.(false); }

  /** Four locked legs and a lot of grass. */
  X.skid = (a, then) => {
    const d = dist(a, P), h = heading(P, a), len = d - NOSES, x0 = P.pos.x, z0 = P.pos.z; if (len < 0.4 || lane(x0, z0, h, len) < len - 0.6) return false; const v0 = Math.max(6, P.speed), T1 = clamp((2 * len) / v0, 0.45, 1.3), ux = fwdX(h), uz = fwdZ(h), ax = a.pos.x, az = a.pos.z; let t = 0, puff = 0, wait = 0;
    P.winding = false; P.windup = 0; P.recoil(-0.1); a.set('notice', 6); a.speed = 0; E.emit('you:skid', { to: a, secs: T1 });
    P.locked = { type: 'skid', input: true, look: true, move: true, immune: true, camera(cam) { cam.position.y -= 0.42 * Math.sin(Math.PI * clamp(t / T1) ** 0.7); },
      update(dt) {
        const real = realTime(dt); t += real; const k = clamp(t / T1); P.vel.set(0, 0, 0); P.pos.x = x0 + ux * len * (2 * k - k * k); P.pos.z = z0 + uz * len * (2 * k - k * k); P.pos.y = G.terrain.heightAt(P.pos.x, P.pos.z); P.yaw = wrapPi(P.yaw + wrapPi(h - P.yaw) * (1 - Math.exp(-10 * real))); P.pitch = damp(P.pitch, -0.1 * (1 - k), 8, real); a.pos.x = ax; a.pos.z = az; a.look = P.eye; a.alert = 0.8;
        if (k < 1) { P.addShake(0.35 * (1 - k), 0.2); if ((puff -= real) < 0) { puff = 0.045; const s = G.rng.sign() * 0.34; K.dust(P.pos.x + ux * 1.3 - uz * s, P.pos.z + uz * 1.3 + ux * s, 3 + 3 * (1 - k), 0.7, 2.2); G.ground?.mark?.(P.pos.x + ux * 0.8 - uz * s, P.pos.z + uz * 0.8 + ux * s, h, 'hoof'); } return; }
        if (!wait) { K.dust(P.pos.x + ux * 1.6, P.pos.z + uz * 1.6, 12, 1, 2); P.recoil(0.06); G.shake(0.3, 0.2); a.act = 'take'; } a.act = 'take'; if ((wait += real) > 0.75) { P.locked = null; a.next(); then?.(); }
      } }; return true;
  };
  X.clear = () => { if (P.locked?.type === 'flown' || P.locked?.type === 'skid') { P.locked = null; P.thrown = false; } };
  return X;
}
