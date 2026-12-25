// How paws get about: round trunks, along the water's edge, over hummocks. Cheap when nobody is close enough to look.
import { clamp, damp, dampAngle, wrapPi, fwdX, fwdZ } from '../../core/math.js';

const DETOURS = [0.5, 1.0, 1.6, 2.3];             // radians to either side, tried in turn when the way ahead is blocked
export const HIDE = 150;                          // metres from the camera beyond which a model is switched off

export function createLegs(G, eyes) {
  const T = G.terrain, found = [];
  /** Room for something `r` wide here, in water no deeper than `wade`? */
  const free = (x, z, r, wade) => {
    if (x * x + z * z > 450 * 450 || T.waterDepthAt(x, z) > wade) return false;
    found.length = 0; G.colliders.query(x, z, r, found);
    for (const it of found) if (!it.soft && it.h > 0.6) return false;
    return true;
  };
  const ahead = (a, yaw, reach) => { const x = fwdX(yaw), z = fwdZ(yaw), r = a.radius * 0.75; return free(a.pos.x + x * reach, a.pos.z + z * reach, r, a.wade) && free(a.pos.x + x * reach * 0.5, a.pos.z + z * reach * 0.5, r, a.wade); };

  return {
    free,
    /** The fields step() and pose() keep on an actor. */
    equip: (a, o) => Object.assign(a, { wade: 0.55, float: 0.5, len: 1, vel: 0, turn: 0, pitch: 0, probe: 0, detour: 0, side: 1, depth: 0, tip: 0, roll: 0, lift: 0, back: 0, aside: 0, shown: true, lag: 0, state: '', t: 0, speed: 0, aiming: 0, detect: 0, known: 0, alive: true, hidden: false, st: { speed: 0, turn: 0, action: 'idle', t: 0, headYaw: 0, headPitch: 0, alert: 1, side: 1, k: 0 } }, o),
    /** Turn toward `heading` and go at `speed` m/s (negative walks backwards). turn and acc are rates per second. Returns what it walked into, if anything. */
    step(a, dt, heading, speed, turn = 7, acc = 8, blind = false) {
      if (blind) { a.probe = 0.05; a.detour = 0; }
      a.probe -= dt;
      if (a.probe <= 0) {                                         // look for a way round a few times a second, keep to the same side
        a.probe = 0.1 + 0.05 * G.rng.next(); a.detour = 0;
        if (speed > 0.3) { const reach = 1.3 + speed * 0.28; if (!ahead(a, heading, reach)) { a.detour = Math.PI; out: for (const k of DETOURS) for (const s of [a.side, -a.side]) if (ahead(a, heading + k * s, reach)) { a.detour = k * s; a.side = s; break out; } } }
      }
      const want = heading + a.detour, y0 = a.yaw, x0 = a.pos.x, z0 = a.pos.z;
      a.yaw = dampAngle(a.yaw, want, turn, dt); a.turn = dt > 0 ? wrapPi(a.yaw - y0) / dt : 0;
      const bend = speed > 0 ? clamp(Math.cos(wrapPi(want - a.yaw)) * 1.25, 0.2, 1) : 1;   // slow down through sharp turns
      a.vel = damp(a.vel, speed * bend, acc, dt); a.pos.x += fwdX(a.yaw) * a.vel * dt; a.pos.z += fwdZ(a.yaw) * a.vel * dt;
      const bump = G.colliders.resolve(a.pos, a.radius * 0.7);
      a.depth = T.waterDepthAt(a.pos.x, a.pos.z);
      if (a.depth > a.wade && a.depth > T.waterDepthAt(x0, z0)) { a.pos.x = x0; a.pos.z = z0; a.vel *= 0.5; a.depth = Math.min(a.depth, a.wade); }
      a.speed = Math.abs(a.vel); this.ground(a); return bump;
    },
    /** Keep `gap` metres from your backbone, chest to rump, so nobody ends up standing inside you. */
    clear(a, gap) {
      const P = G.player, fx = fwdX(P.yaw), fz = fwdZ(P.yaw), t = clamp(-((a.pos.x - P.pos.x) * fx + (a.pos.z - P.pos.z) * fz), 0, 1.9);
      let dx = a.pos.x - P.pos.x + fx * t, dz = a.pos.z - P.pos.z + fz * t, d = Math.hypot(dx, dz); if (d >= gap) return; if (d < 0.05) { dx = -fz; dz = fx; d = 1; }
      a.pos.x += (dx / d) * (gap - Math.min(d, gap)); a.pos.z += (dz / d) * (gap - Math.min(d, gap));
    },
    /** Feet on the ground, or afloat. */
    ground(a) { a.pos.y = T.heightAt(a.pos.x, a.pos.z) + Math.max(0, a.depth - a.float); },
    /** Put the model where the actor is and animate it. Fill a.st first. tip, roll, lift, back and aside move the picture and not the animal. */
    pose(a, dt) {
      const c = G.camera.position, d = Math.hypot(a.pos.x - c.x, a.pos.z - c.z), show = d < HIDE;
      if (show !== a.shown) { a.shown = show; a.model.setVisible?.(show); }
      if (!show || G.noRender) return;
      const g = a.model.group, f = a.len * 0.42, fx = fwdX(a.yaw) * f, fz = fwdZ(a.yaw) * f, s = a.st;
      const tilt = a.depth > a.float ? 0 : Math.atan2(T.heightAt(a.pos.x + fx, a.pos.z + fz) - T.heightAt(a.pos.x - fx, a.pos.z - fz), 2 * f); a.pitch = damp(a.pitch, clamp(tilt, -0.7, 0.7), 9, dt);
      g.position.set(a.pos.x - fwdX(a.yaw) * a.back + Math.cos(a.yaw) * a.aside, a.pos.y + a.lift, a.pos.z - fwdZ(a.yaw) * a.back - Math.sin(a.yaw) * a.aside); g.rotation.set(a.pitch + a.tip, a.yaw, a.roll, 'YXZ');
      a.lag += dt; if (d <= 60 || (G.frame + a.id) % 3 === 0) { s.speed = a.speed; s.turn = a.turn; s.t = a.t; a.model.update(a.lag, s); a.lag = 0; }     // far away: animate every third frame
      eyes?.shine(a);
    },
  };
}
