// Deb. The only one who is good at this. A long way off, flat on her stomach, patient. The glint is your warning; the shot is a second behind it.
import { clamp, yawTo, wrapPi, fwdX, fwdZ } from '../../../core/math.js';
import { hold } from '../moves.js';
import { alarm } from '../hunt.js';

const NEAR = 104, FAR = 146, REST = 7, GLINT = 1.3, TURNS = 3, FOUND = 13;   // metres to her nest, seconds between shots, seconds of warning, seconds after a sister's shot, metres at which the game is up
/** Somewhere to lie with a clear line to where you are now, not in your view while she moves. */
function nest(a) {
  const { H } = a, { G, nav } = H, P = G.player, R = G.rng; let best = null, bs = 0.22; for (let i = 0; i < 46; i++) {
    const y = R.range(0, 6.283), d = R.range(NEAR, FAR), x = P.pos.x + fwdX(y) * d, z = P.pos.z + fwdZ(y) * d; if (Math.hypot(x, z) > 440 || nav.solid(x, z, 0.8) || G.terrain.waterDepthAt(x, z) > 0 || G.terrain.slopeAt(x, z) > 0.8) continue; const h = G.terrain.heightAt(x, z); if (Math.abs(wrapPi(y - P.yaw)) < 0.8 && G.terrain.forestAt(x, z) < 0.15) continue;
    const s = G.sight({ x, y: h + 0.55, z }, { x: P.eye.x, y: P.eye.y - 0.3, z: P.eye.z }) + clamp((h - P.pos.y) / 40, 0, 0.25) * 0.5; if (s > bs) { bs = s; best = { x, z }; }
  } return best;
}
/** Gone from here, found again over there. Only ever while you are not looking. */
function* move(a) {
  const { H } = a, G = H.G; a.act = 'prone'; for (let t = 0; t < 40;) { if (!H.guns.onScreen(a) || a.dist > 150 || a.dist > 70 && t > 12) { const n = nest(a); if (n) { a.pos.set(n.x, G.terrain.heightAt(n.x, n.z), n.z); a.sight = 0; a.yaw = yawTo(n.x, n.z, G.player.pos.x, G.player.pos.z); a.hidden = true; return true; } } t += 2; yield* hold(2); } return false;
}
export const type = {
  nerve: 9, bite: 1.9, stoic: true, aloof: true, hidden: true, scope: true, dark: true, busy: true, eyes: 210, wits: 3, forget: 0.04, range: [0, 160], react: { hold: 1 }, unshaken: () => true,
  setup(a) { a.alone = true; a.eyeH = 0.5; a.perched = true; a.scentY = 0.6; a.aimSkill = 0.94; },
  tick(a) { if (a.alive && !a.retired && !a.up) a.perched = true; },
  *calm(a) {
    const { H } = a, { G } = H, P = G.player, E = G.events; let shots = 2, rest = 3, seen = 0;
    for (;;) {
      a.act = 'prone'; a.detect = 0; if (shots >= 2) { yield* move(a); shots = 0; rest = 4; seen = 0; }
      const dt = yield; if (a.dist < FOUND) return void a.go('alarm'); a.yaw += clamp(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw), -dt, dt); rest -= dt; if (a.sight < 0.2 || !H.guns.canShoot()) { seen = Math.max(0, seen - dt); if ((a.blindT = (a.blindT || 0) + dt) > 14) { a.blindT = 0; shots = 2; } continue; } a.blindT = 0; seen += dt;
      if (rest > 0 || seen < 1.5 || !H.guns.ask(a) || H.list.some((q) => q !== a && q.type.scope && (q.aiming > 0 || G.time - q.shotT < TURNS))) continue;
      // The lens catches the light. Then you have as long as it takes to say so.
      const x = a.pos.x + fwdX(a.yaw) * 0.7, z = a.pos.z + fwdZ(a.yaw) * 0.7, y = a.pos.y + 0.45; E.emit('hunter:glint', { hunter: a, x, y, z }); H.guns.aiming.add(a); let t = 0, lost = 0;
      try { while (t < GLINT && lost < 0.3) { const dt = yield; t += dt; lost = a.sight < 0.18 || !H.guns.canShoot() ? lost + dt : 0; a.aiming = t / GLINT; if (Math.random() < 0.5) G.fx.burst({ x, y, z, n: 1, kind: 'spark', color: [5, 4.6, 3.6], size: 0.9 + 1.4 * Math.sin((t / GLINT) * 3.14), life: 0.07, speed: 0, lit: 0 }); E.emit('hunter:aim', { hunter: a, t: a.aiming }); } } finally { H.guns.aiming.delete(a); a.aiming = 0; }
      if (lost >= 0.3) { rest = 1.5; continue; } H.guns.fire(a); shots++; rest = REST; E.emit('hunter:reload', { hunter: a }); yield* hold(1.6);
    }
  },
  /** You found her. She is not going to make a fuss about it. */
  *alarm(a) { const { H } = a; a.up = true; a.perched = false; a.hidden = false; a.eyeH = 1.62; a.detect = 1; a.unaware = false; a.face = 'player'; a.look = 'player'; a.act = 'getup'; H.speech.line(a, 'near', 'aside', { delay: 0.5 }); yield* hold(1.2); a.act = null; yield* hold(3, () => a.dist > 25); a.type.aloof = false; a.type.scope = false; yield* alarm(a); },
  hit(a, h) { a.hp -= h.power > 0.8 && h.kind === 'charge' && a.hp === 2 && h.sneaky ? 2 : 1; if (a.hp <= 0) return null; H(a).speech.line(a, 'stagger', 'aside', { prio: 90, delay: 0.3 }); a.up = true; a.perched = false; a.hidden = false; a.unaware = false; a.go('stagger'); return { absorb: true }; },
  *stagger(a) { a.eyeH = 1.62; a.open = true; a.face = 'player'; a.act = 'trip'; yield* hold(0.6); a.act = 'getup'; yield* hold(1.3); a.open = false; a.act = null; a.go('alarm'); },
};
const H = (a) => a.H;
