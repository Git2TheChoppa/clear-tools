// Kevin. A grey jay who moved in uninvited. He looks around, hops, hangs on when it gets rough, and loses it when somebody takes aim at you.
import { clamp, damp, wrapPi } from '../../core/math.js';
const { sin, max, min, PI } = Math;

export function createBird(G) {
  const r = G.rng; let t = 0, next = 0, look = 0, lookTo = 0, tilt = 0, tiltTo = 0, hop = 1, hopAt = 2, turn = 0, turnTo = 0, open = 0, panic = 0, fright = 0, flick = 0;
  return {
    /** Something shook the whole tree. */
    startle(k) { fright = min(1.6, fright + k); },
    /** bones: {body, head, tail, wingL, wingR}, each with .rest. facing: which way the nest is turned in the view. ride 0..1: how rough the trip is. */
    update(dt, bones, facing, ride) {
      t += dt; fright = max(0, fright - dt); let foe = null; for (const h of G.hud?.threats || []) if (h.aiming && (!foe || h.level > foe.level)) foe = h; panic = damp(panic, foe ? 1 : 0, foe ? 9 : 2.5, dt); const wild = max(panic, min(1, fright * 1.4));
      // the nest front (+Z) is what the player sees; an angle of the view (0 = straight ahead, + = right) becomes PI - angle here
      const threat = foe ? wrapPi(PI - foe.angle - facing) : 0;
      if ((next -= dt) < 0) { if (panic > 0.4) { next = r.range(0.12, 0.3); lookTo = r.chance(0.65) ? clamp(wrapPi(threat - turn), -1.5, 1.5) : clamp(wrapPi(-facing - turn), -1.4, 1.4); tiltTo = r.range(-0.2, 0.2); } else { next = r.range(0.35, 2.4); lookTo = r.range(-1.35, 1.35); tiltTo = r.chance(0.45) ? r.range(-0.5, 0.5) : 0; } }
      look = damp(look, lookTo, 24, dt); tilt = damp(tilt, tiltTo, 14, dt);
      if ((hopAt -= dt) < 0 && hop >= 1) { hop = 0; hopAt = panic > 0.4 ? r.range(0.16, 0.34) : r.range(2.2, 7); turnTo = panic > 0.4 ? threat * 0.6 + r.range(-0.5, 0.5) : r.range(-0.9, 0.9); if (r.chance(0.6)) flick = 1; }
      hop = min(1, hop + dt / 0.17); turn += wrapPi(turnTo - turn) * (hop < 1 ? 1 - Math.exp(-dt * 22) : 0); flick = max(0, flick - dt * 3.5);
      open = damp(open, clamp(wild * 0.95 + ride * 0.5), 14, dt); const beat = sin(t * 2 * PI * (6 + 4 * wild)), up = sin(PI * min(1, hop)) * (0.016 + 0.02 * wild), { body, head, tail, wingL, wingR } = bones;
      body.position.y = body.rest.y + up + open * 0.004 * beat; body.rotation.set(0.12 * ride + 0.1 * wild - up * 6 + sin(t * 2.1) * 0.015, turn, 0.03 * sin(t * 1.3) + 0.09 * ride * sin(t * 9), 'YXZ'); head.rotation.set(-0.1 * wild + 0.07 * sin(t * 0.9), look, tilt, 'YXZ'); tail.rotation.set(sin(flick * PI) * 0.35 - 0.25 * open, 0, 0);
      for (const w of [wingL, wingR]) { const s = w.rest.x > 0 ? 1 : -1; w.rotation.set(0, -s * 1.25 * open, s * open * (0.35 + 0.75 * beat * (0.3 + 0.7 * wild)), 'ZYX'); }
    },
  };
}
