// Guns, and the rules that keep them fair:
//   - only a few people aim at once (shared tokens), and never two shots on top of each other
//   - the first shot after a quiet spell always misses, close enough to hear it go by; so does anybody's first shot from behind you
//   - whether a shot hits is decided when the trigger is pulled, from things you control: speed, angle, distance, cover, their nerves
//   - after every shot there is a long, visible fumble. That is your turn, and nothing that happens in between gives it back to him
//   - nobody aims at a moose who is fighting, dancing, trapped or asleep, and when that is over the first shot misses again
//   - they get quicker as the alert level on the HUD climbs, and when they can see that you are in a bad way. Lying low and eating is the answer to both
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapPi, yawTo, fwdX, fwdZ } from '../../core/math.js';
import { hold } from './moves.js';

export const SEEN = 0.22;                               // how clearly they must see you to take aim, see perception.js
const QUIET = 26, GAP = 0.8, MERCY = 1.3, REST = 2;         // seconds: a lull that resets the free miss, between any two shots, after you were hit, after a duel
const BITE = 1.5, SHARP = 2.2;                           // how hard a hit hurts, times the damage on the person's card: a weekend hunter, and anybody the valley knows by name
const EDGE = 0.5, WOBBLY = 0.52;                       // how much quicker everybody is at full alert. Below this share of your health you look finished, and they can tell
const AMMO = { rifle: [230, 'bullet'], shotgun: [190, 'bullet'], scoped: [320, 'bullet'], crossbow: [80, 'arrow'], dart: [88, 'dart'] };
const muzzle = new THREE.Vector3(), aim = new THREE.Vector3(), dir = new THREE.Vector3();

export function createGuns(H) {
  const { G } = H, P = G.player, E = G.events, aiming = new Set(); let shotAt = -99, wait = 0, duel = false;
  E.on('player:hurt', ({ by, dmg }) => {
    if (by?.kind !== 'hunter') return; wait = Math.max(wait, G.time + MERCY); if (!P.alive || !S.weak() || P.hp + dmg < P.maxHp * WOBBLY) return;
    let near = null; for (const a of H.list) if (a.alive && a.armed && !a.unaware && a.sight > SEEN && !(near && near.dist < a.dist)) near = a; if (near) H.speech.line(near, 'wobble', 'shout', { delay: 0.5, prio: 62 });
  });

  /** Winter: the bolt is made of metal and so are the fingers. */
  const cold = () => G.env.season === 1;
  /** What a flying friend, and half a tonne of moose coming straight at him, do to somebody's front sight. Weekend hunters flinch. Deb does not. */
  const nerves = (a) => (a.type.stoic ? 1 : lerp(0.75, 1, clamp(a.nerve * 2.2)) * (P.charging ? lerp(0.45, 1, a.skill) : 1));
  /** The valley learns: every year they bring something a little bigger. */
  const older = () => 1 + 0.05 * Math.min(4, (G.run?.year || 1) - 1);
  /** Would you see him do it? */
  const onScreen = (a) => { const c = G.camera, half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect); return Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) - P.yaw)) < half * 0.95; };
  /** 1 on a quiet morning, less for every friend you have launched lately (that is the alert level on the HUD), least of all when you wobble. */
  const haste = () => 1 - EDGE * (S.weak() ? 1 : clamp(G.director.heat / 5));
  /** Seconds from raising the gun to pulling the trigger. The first one of an encounter is fired in a panic and never hits; follow-ups are quicker because he has only just had you in his sights. */
  const aimTime = (a) => Math.max(1.1, haste() * lerp(2.4, 1.1, a.skill) * lerp(0.85, 1.25, clamp((a.dist - 10) / 80)) * (S.quiet ? 0.6 : G.time - a.shotT < 7 ? 0.66 : 1)) * (cold() ? 1.25 : 1) * (1 + 0.6 * Math.min(1, P.mods.hesitate || 0));

  // ---- where the bullet goes ----
  const balls = [[0, 0.35, 0], [-0.95, 0.72, 1], [-1.95, 0.66, 1]];   // the three spheres combat.js tests: head, chest, rump
  /** Does a ray from o along d stay clear of the whole moose by `gap`, as he will be in `lead` seconds? near = distance by which it passes the head. */
  function clears(o, d, lead, gap) {
    let near = 9; for (const [back, r, low] of balls) { const x = P.pos.x + P.vel.x * lead + fwdX(P.yaw) * back - o.x, y = (low ? P.pos.y + 1.45 * P.scale : P.eye.y) - o.y, z = P.pos.z + P.vel.z * lead + fwdZ(P.yaw) * back - o.z; const t = x * d.x + y * d.y + z * d.z, q = Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t); if (q < r + gap) return 0; if (!low) near = q; }
    return near;
  }
  /** Turn a perfect shot into one that parts your hair. */
  function spoil(o, d, lead) {
    const hx = P.pos.x + P.vel.x * lead, hy = P.eye.y, hz = P.pos.z + P.vel.z * lead, sx = d.z, sz = -d.x, l = Math.hypot(sx, sz) || 1;
    for (let i = 0; i < 12; i++) { const w = G.rng.range(0.55, 1.7) * G.rng.sign(), h = G.rng.range(-0.5, 0.9); dir.set(hx + (sx / l) * w - o.x, hy + h - o.y, hz + (sz / l) * w - o.z).normalize(); const near = clears(o, dir, lead, 0.14); if (near && near < 2.2) return dir; }
    return dir.set(hx - o.x, hy + 1.05 - o.y, hz - o.z).normalize();
  }

  /** Nothing solid between him and the middle of you. */
  function lane(a) { a.model.muzzle(muzzle); aim.set(P.pos.x - fwdX(P.yaw) * 0.6 - muzzle.x, P.pos.y + 1.5 * P.scale - muzzle.y, P.pos.z - fwdZ(P.yaw) * 0.6 - muzzle.z); const l = aim.length(); aim.divideScalar(l); return !G.colliders.raycast(muzzle.x, muzzle.y, muzzle.z, aim.x, aim.y, aim.z, l - 1, { skip: (it) => it.soft || it.ref === a.trunk }); }

  const S = {
    aiming, onScreen, haste, older,
    get quiet() { return G.time - shotAt > QUIET; },
    canShoot: () => P.alive && !H.engaged() && !P.underwater,
    weak: () => P.hp < P.maxHp * WOBBLY,
    ask: (a) => a.armed && S.canShoot() && G.time > wait && (aiming.has(a) || aiming.size < ((G.run?.year || 1) >= 3 ? 3 : 2)),
    /** 0..1 for this trigger pull, if nothing solid is in the way. */
    chance(a) {
      const d = a.dist, dx = (P.pos.x - a.pos.x) / (d || 1), dz = (P.pos.z - a.pos.z) / (d || 1), side = clamp(Math.abs(P.vel.x * -dz + P.vel.z * dx) / 10.6), pace = clamp(P.speed / 13);
      const far = d < 40 ? 1 : d < 80 ? lerp(1, 0.72, (d - 40) / 40) : lerp(0.72, 0.3, clamp((d - 80) / 60));
      return a.aimSkill * (a.type.scope ? 1 : far) * (1 - 0.68 * side) * (1 - 0.15 * pace) * smooth(0.08, 0.45, a.sight) * nerves(a) * (1 - 0.35 * Math.min(1, P.mods.hesitate || 0)) * (S.weak() ? 1.6 : 1) * (cold() ? 0.85 : 1);
    },
    /** A friend standing in the way. */
    blocked(a) {
      const dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1; for (const q of H.people) { if (q === a || !q.alive) continue; const x = q.pos.x - a.pos.x, z = q.pos.z - a.pos.z, t = (x * dx + z * dz) / l; if (t > 0.3 && t < l + 1 && Math.abs((x * dz - z * dx) / l) < 0.75 && Math.abs(q.pos.y - a.pos.y) < 2.5) return q; }
      return null;
    },
    /** One of the pellets that never matter: goes wide of you by design. */
    pellet(a, spread) { for (let i = 0; i < 6; i++) { const y = a.yaw + G.rng.range(-spread, spread) * (1 + i * 0.3); dir.set(fwdX(y), G.rng.range(-0.12, 0.06), fwdZ(y)).normalize(); if (clears(muzzle, dir, 0.05, 0.1)) { G.combat.fire({ from: muzzle, dir, speed: 190, dmg: 0, by: a, spread: 0 }); return; } } },
    /** Pull the trigger. hit: force it one way or the other. at: a yaw to miss along, for guns that swing slower than you move. */
    fire(a, { hit, dmg = a.def.dmg * (a.def.weapon === 'dart' ? 1 : (a.type.bite ?? (a.def.generic ? BITE : SHARP)) * older()), at = null, quiet = false } = {}) {
      const [speed, kind] = AMMO[a.def.weapon] || AMMO.rifle; a.hello = S.quiet; a.model.group.updateMatrixWorld(); a.model.muzzle(muzzle); hit ??= !S.quiet && (a.shots > 0 || onScreen(a)) && G.rng.chance(S.chance(a));
      const lead = Math.hypot(P.pos.x - muzzle.x, P.pos.z - muzzle.z) / speed; aim.set(P.pos.x + P.vel.x * lead + fwdX(P.yaw) * -0.6, P.pos.y + 1.5 * P.scale, P.pos.z + P.vel.z * lead + fwdZ(P.yaw) * -0.6).sub(muzzle).normalize();
      let to = hit ? aim : null; if (!hit && at !== null) { dir.set(fwdX(at), aim.y - 0.03, fwdZ(at)).normalize(); if (clears(muzzle, dir, lead, 0.12)) to = dir; }
      const b = G.combat.fire({ from: muzzle, dir: to || spoil(muzzle, aim, lead), speed, dmg, by: a, spread: 0, kind }); shotAt = G.time; wait = Math.max(wait, G.time + GAP); a.empty = true; a.shots++; a.shotT = G.time; E.emit('hunter:shoot', { hunter: a });
      if (!quiet) { if (G.rng.chance(0.42)) H.speech.line(a, 'shoot', 'shout'); else if (!hit && G.rng.chance(0.6)) H.speech.line(a, 'miss', 'talk', { delay: 0.7, still: () => a.alive }); } return b;
    },
    /** Raise the gun, line you up, shoot. Returns 'fired' | 'lost' (you slipped away) | 'blocked' | 'busy' (others are at it). */
    *shot(a, { time, pose = 'aim', turn = true, seen = SEEN } = {}) {
      if (a.empty && a.armed) yield* S.reload(a); if (!S.ask(a)) return 'busy'; aiming.add(a); const unseen = !onScreen(a); let raise = 0.25, lost = 0, stuck = 0; a.goal = null; a.act = pose; a.aiming = 0; if (turn) a.face = 'player'; if (unseen) H.speech.line(a, 'warn', 'warn');
      try {
        for (;;) {
          const dt = yield; if (!S.canShoot()) return 'lost'; lost = a.sight < seen ? lost + dt : Math.max(0, lost - dt * 2); if (lost > 0.45) return 'lost'; if ((raise -= dt) > 0) continue;
          if (turn && Math.abs(wrapPi(yawTo(a.pos.x, a.pos.z, P.pos.x, P.pos.z) - a.yaw)) > 0.4) continue;
          if (a.sight > seen) a.aiming = Math.min(G.time < wait ? 0.94 : 1, a.aiming + dt / ((time ?? aimTime(a)) * (unseen ? 1.5 : 1))); E.emit('hunter:aim', { hunter: a, t: a.aiming }); if (a.aiming < 1) continue;
          if (S.blocked(a)) { if (!stuck) H.speech.line(a, 'blocked', 'shout'); if ((stuck += dt) > 1.1) return 'blocked'; continue; }
          if (!lane(a) && !G.rng.chance(0.2)) return 'blocked';
          S.fire(a); return 'fired';
        }
      } finally { aiming.delete(a); a.aiming = 0; }
    },
    /** Work the bolt, look for shells, find lip balm, stand on a crossbow and pull. Your turn. After the one that was only a hello he is a good deal quicker about it. */
    *reload(a, { time, act = 'reload', quick = a.hello } = {}) {
      a.open = true; a.act = 'shoot'; try {
        yield* hold(0.32); E.emit('hunter:reload', { hunter: a }); a.act = act; const slip = !quick && G.rng.chance(lerp(0.42, 0.04, a.skill)); let t = haste() * (time ?? lerp(2.7, 1.6, a.skill) * (quick ? 0.68 : 1) * (a.def.weapon === 'crossbow' ? 1.5 : 1)) * (cold() ? 1.35 : 1) * G.rng.range(0.88, 1.12); if (slip) { t += 0.7; H.speech.line(a, 'fumble', 'talk', { delay: 0.6, still: () => a.open }); } else if (!quick && G.rng.chance(0.4)) H.speech.line(a, cold() && !a.type.stoic && G.rng.chance(0.6) ? 'cold' : 'reload', 'talk', { delay: 0.4, still: () => a.open });
        yield* hold(t); a.empty = false;
      } finally { a.open = false; a.act = null; }
    },
    /** Once a step. You have just walked out of a duel or a dance: a breath for you, and the courtesy of a first shot that only says hello. */
    update() { const now = !!(G.hud.fight || G.hud.court); if (duel && !now) { shotAt = -99; wait = Math.max(wait, G.time + REST); } duel = now; },
    clear() { aiming.clear(); shotAt = -99; wait = 0; duel = false; },
  };
  return S;
}
