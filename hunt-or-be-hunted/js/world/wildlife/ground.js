// On foot: hares that were a clump of grass until just now, squirrels defending a tree nobody wants, and a fox with somewhere to be.
import { clamp, damp, dampAngle, lerp, smooth, wrapPi, dist2 } from '../../core/math.js';
import { furred, glance, poseBeast } from './moves.js';

const { sin, cos, atan2, max, min, abs, PI } = Math;
const bearing = (ax, az, bx, bz) => atan2(ax - bx, az - bz);

/** Trot, gallop or hop toward a heading, round whatever is in the way. Returns false when it cannot. */
function run(W, a, dt, heading, speed, turn = 6, r = 0.22) {
  a.look = (a.look || 0) - dt; if (a.look <= 0) { a.look = 0.12; a.bend = 0; const reach = 0.8 + a.v * 0.22; if (!W.clear(a.x - sin(heading) * reach, a.z - cos(heading) * reach, r)) for (const k of [0.6, -0.6, 1.2, -1.2, 2, -2]) if (W.clear(a.x - sin(heading + k) * reach, a.z - cos(heading + k) * reach, r)) { a.bend = k; break; } }
  a.yaw = dampAngle(a.yaw, heading + (a.bend || 0), turn, dt); a.v = damp(a.v, speed, 6, dt); const x = a.x - sin(a.yaw) * a.v * dt, z = a.z - cos(a.yaw) * a.v * dt; if (W.T.waterDepthAt(x, z) > 0.12) { a.v *= 0.6; a.bend = (a.bend || 0) + 1; return false; } a.x = x; a.z = z; stand(W, a, dt); return true;
}
/** Feet on the slope. */
function stand(W, a, dt) { const T = W.T, l = a.kind.size * 0.4 * a.scale, fx = -sin(a.yaw) * l, fz = -cos(a.yaw) * l; a.y = T.heightAt(a.x, a.z) + W.snow; a.pitch = damp(a.pitch, atan2(T.heightAt(a.x + fx, a.z + fz) - T.heightAt(a.x - fx, a.z - fz), 2 * l), 10, dt); }

// ---------------------------------------------------------------- snowshoe hares
export function hares(W) {
  const { rng, T, G } = W, all = []; let wait = 2; const go = (a, s) => { a.state = s; a.t = 0; };
  function sit() {
    const me = W.you.here ? W.you : W.eye, moving = me.speed > 1.5, g = (moving ? me.yaw : rng.range(0, 6.28)) + rng.range(-0.38, 0.38), r = rng.range(17, 27), x = me.x - sin(g) * r, z = me.z - cos(g) * r; if (T.waterDepthAt(x, z) > 0 || T.roadAt(x, z) > 0.3 || !W.clear(x, z, 0.5) || T.grassAt(x, z) + T.forestAt(x, z) < 0.25) return;
    const a = W.take('hare'); if (!a) return; furred(a, rng); Object.assign(a, { x, z, yaw: rng.range(0, 6.28), scale: rng.range(1, 1.15), state: 'form', t: 0, crouch: 1, up: 0, ears: 1.2, brave: rng.range(3.6, 5.6), feed: rng.range(3, 9) }); if (W.season === 1) a.tint = [0.86, 0.87, 0.9, 1]; else if (W.season === 2 && rng.chance(0.5)) a.tint = [0.6, 0.54, 0.46, 0.55]; all.push(a);
  }
  function bolt(a, from) { if (a.state === 'bolt') return; a.away = from + rng.range(-0.5, 0.5); a.zig = 0; a.side = rng.sign(); go(a, 'bolt'); dirt(a, 5); }
  const dirt = (a, n) => { if (a.dist < 30) G.fx.burst?.({ x: a.x, y: a.y + 0.06, z: a.z, n, kind: 'puff', color: W.white ? [0.9, 0.93, 1] : [0.36, 0.3, 0.2], size: 0.22, grow: 0.6, speed: 1.2, up: 0.9, life: 0.5, alpha: W.white ? 0.6 : 0.3 }); };
  const S = {
    /** Being a clump of grass. */
    form(a, dt) { a.crouch = damp(a.crouch, 1, 5, dt); a.ears = damp(a.ears, 1.25, 6, dt); a.go = damp(a.go, 0, 8, dt); a.up = damp(a.up, 0, 6, dt); a.lookY = 0; stand(W, a, dt); if (a.t > a.feed && W.away(a) > 11) { a.feed = rng.range(4, 9); go(a, rng.chance(0.5) ? 'sniff' : 'hop'); a.turn2 = a.yaw + rng.range(-1, 1); } },
    sniff(a, dt) { const on = a.t < 3; a.crouch = damp(a.crouch, 0, 5, dt); a.up = damp(a.up, on ? 0.95 : 0, 6, dt); a.ears = damp(a.ears, on ? 0 : 0.8, 8, dt); glance(a, dt, W.you, 0.5, 1); if (a.t > 3.6) go(a, 'form'); },
    hop(a, dt) { a.crouch = damp(a.crouch, 0.2, 5, dt); a.ears = damp(a.ears, 0.35, 5, dt); const k = a.t % 0.95 < 0.5 ? 1 : 0; run(W, a, dt, a.turn2, k * 1.7, 4); a.go = damp(a.go, k * 0.6, 9, dt); a.phase = k ? a.phase + dt * 12 : a.phase; if (a.t > 3) go(a, 'form'); },
    /** From nought to gone, with corners. */
    bolt(a, dt) { a.crouch = damp(a.crouch, 0, 14, dt); a.up = 0; a.ears = damp(a.ears, 1.1, 10, dt); a.lookY = 0; if ((a.zig -= dt) < 0) { a.zig = rng.range(0.35, 0.75); a.side = -a.side; a.bank = a.away + a.side * rng.range(0.25, 0.75); if (a.t > 0.2) dirt(a, 2); } run(W, a, dt, a.bank, 11.5, 9); a.go = damp(a.go, 1, 12, dt); a.phase += dt * 21; a.roll = damp(a.roll, a.side * -0.2, 8, dt); },
  };
  return {
    all, update(dt) {
      if ((wait -= dt) < 0) { wait = all.length ? 3 : 0.7; if (all.length < Math.round(lerp(1, 3, W.many))) sit(); }
      for (let i = all.length - 1; i >= 0; i--) { const a = all[i], d = W.away(a); a.t += dt; if (a.state !== 'bolt' && (d < a.brave || (d < a.brave * 1.7 && W.you.speed > 7))) bolt(a, bearing(W.you.x, W.you.z, a.x, a.z)); S[a.state](a, dt); if (a.state !== 'bolt') a.roll = 0; if (a.seen) poseBeast(a, dt, { mode: 'bound', crouch: a.crouch, up: a.up, ears: a.ears }); if (a.dist > 62 || (a.state === 'bolt' && a.t > 1.6 && (a.dist > 34 || !a.seen)) || (!a.seen && a.dist > 38)) { W.give(a); all.splice(i, 1); if (a.state === 'bolt') wait = rng.range(14, 32); } }
    },
    scare(x, z, r) { for (const a of all) if (dist2(x, z, a.x, a.z) < r * 0.4) bolt(a, bearing(x, z, a.x, a.z)); },
    clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

// ---------------------------------------------------------------- red squirrels
export function squirrels(W) {
  const { rng, G } = W, all = []; let wait = 1; const go = (a, s) => { a.state = s; a.t = 0; };
  /** On the bark: round the trunk by `turn`, `up` metres above the roots, head up or head down. */
  function cling(a) { const t = a.tree, r = t.r * (1 - 0.35 * a.up / max(6, t.h)) + 0.012; a.x = t.x - sin(a.turn1) * r; a.z = t.z - cos(a.turn1) * r; a.y = t.y + a.up; const down = a.nose < 0; a.yaw = down ? a.turn1 : a.turn1 + PI; a.pitch = down ? -PI / 2 : PI / 2; a.roll = a.lean2 || 0; }
  function arrive() { const t = W.tree(6, 17, (q) => W.bare(q) && q.r > 0.1 && !all.some((o) => o.tree === q)); if (!t) return; const a = W.take('squirrel'); if (!a) return; furred(a, rng); const face = bearing(t.x, t.z, W.eye.x, W.eye.z); Object.assign(a, { tree: t, scale: rng.range(1.15, 1.35), turn1: face + PI + rng.range(-0.6, 0.6), up: rng.range(2.6, 4.2), nose: -1, state: 'peek', t: 0, goal: face + rng.range(-0.8, 0.8), height: rng.range(1.7, 2.9), scold: rng.range(1, 4), cone: rng.range(3, 9), curl: 0.9, tailUp: 0.9 }); if (W.season === 1) a.tint = [0.3, 0.13, 0.07, 0.4]; cling(a); all.push(a); }
  const scamper = (a, dt, v) => { a.go = damp(a.go, v > 0.05 ? 1 : 0, 14, dt); a.phase += dt * 24 * min(1, v); };
  const S = {
    /** Comes round to your side to see who it is. */
    peek(a, dt) { const left = wrapPi(a.goal - a.turn1), dh = a.height - a.up, v = min(2.2, abs(left) * a.tree.r * 7 + abs(dh) * 3); a.turn1 += clamp(left * 4, -5, 5) * dt; a.up += clamp(dh * 3, -2, 2) * dt; a.lean2 = damp(a.lean2 || 0, clamp(left * 1.4, -1.2, 1.2) * -a.nose, 8, dt); scamper(a, dt, v); if (abs(left) < 0.12 && abs(dh) < 0.1) go(a, 'scold'); },
    /** The complaint, in full. Tail for emphasis. */
    scold(a, dt) {
      scamper(a, dt, 0); a.lean2 = damp(a.lean2, 0, 6, dt); a.lookP = 0.75; a.lookY = clamp(wrapPi(bearing(a.x, a.z, W.eye.x, W.eye.z) - a.turn1) * -1, -0.9, 0.9); const here = W.you.here && a.dist < 15; if ((a.scold -= dt) < 0) { a.scold = here ? rng.range(2.4, 5) : rng.range(8, 20); a.rant = here ? 1.7 : 0.6; W.call('squirrel', a, here ? 'scold' : 'chirp'); } a.rant = max(0, (a.rant || 0) - dt);
      if (here && a.dist < 11 && (a.cone -= dt) < 0) { a.cone = rng.range(6, 13); drop(a); } if (W.away(a) < 3.6) { a.goal = a.turn1 + PI * rng.sign(); a.height = min(a.tree.h * 0.7, a.up + rng.range(1.4, 2.6)); a.nose = 1; go(a, 'hide'); } else if (a.t > a.seed * 9 + 7) { a.goal = bearing(a.tree.x, a.tree.z, W.eye.x, W.eye.z) + rng.range(-0.9, 0.9); a.height = clamp(a.up + rng.range(-1, 1), 1.6, 3.4); a.nose = -1; go(a, 'peek'); }
    },
    /** Other side of the tree. You will never find it there. */
    hide(a, dt) { const left = a.goal - a.turn1; a.turn1 += clamp(left * 5, -7, 7) * dt; a.up = min(a.height, a.up + 2.6 * dt); a.lean2 = damp(a.lean2, clamp(left, -0.9, 0.9), 8, dt); scamper(a, dt, abs(left) > 0.1 || a.up < a.height ? 1.5 : 0); if (a.t > 2.6) { a.goal = bearing(a.tree.x, a.tree.z, W.eye.x, W.eye.z) + rng.range(-0.3, 0.3); a.height = clamp(a.up, 2.4, 4); a.nose = -1; go(a, W.away(a) < 3 ? 'hide' : 'peek'); if (a.state === 'hide') a.goal = a.turn1; } },
  };
  /** A spruce cone, aimed. */
  function drop(a) { G.fx.burst?.({ x: a.x, y: a.y, z: a.z, n: 1, kind: 'chip', color: [0.3, 0.17, 0.08], size: 0.13, speed: 0.6, up: 0.5, life: 1.6, gravity: -9.5, ground: true, spin: 6 }); W.call('squirrel', a, 'cone'); }
  return {
    all, update(dt) {
      if (W.night > 0.6) { for (let i = all.length - 1; i >= 0; i--) if (!all[i].seen) { W.give(all[i]); all.splice(i, 1); } } else if ((wait -= dt) < 0) { wait = 1.6; if (all.length < Math.round((W.season === 1 ? 2 : 3) * W.many)) arrive(); }
      for (let i = all.length - 1; i >= 0; i--) { const a = all[i]; a.t += dt; if (a.tree.standing === false || (a.dist > 32 && !a.seen) || a.dist > 48) { W.give(a); all.splice(i, 1); continue; } S[a.state](a, dt); if (a.state !== 'scold') a.lookY = a.lookP = 0; cling(a); if (a.seen) { const r = a.rant > 0 ? sin(W.t * 26) * 0.22 : 0; poseBeast(a, dt, { mode: 'bound', stride: 0.55, crouch: 0.2, splay: 0.95, tail: 1.1 + r, curl: 0.75 + r * 0.6 }); } }
    },
    scare(x, z, r, why) { for (const a of all) if (why === 'ram' && dist2(x, z, a.tree.x, a.tree.z) < 1.2) { a.height = min(a.tree.h * 0.7, a.up + 3); a.nose = 1; a.goal = a.turn1 + 4; go(a, 'hide'); W.call('squirrel', a, 'scold'); } },
    clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

// ---------------------------------------------------------------- fox
export function fox(W) {
  const { rng, T, G } = W; let a = null, wait = 12, state = 'trot', t = 0, line = 0, mouse = 0; const go = (s) => { state = s; t = 0; };
  function arrive() {
    const e = W.eye, side = rng.sign(), g = e.yaw + side * rng.range(0.75, 1.0), r = rng.range(26, 38), x = e.x - sin(g) * r, z = e.z - cos(g) * r; if (T.waterDepthAt(x, z) > 0 || !W.clear(x, z, 0.5)) return; a = W.take('fox'); if (!a) return; furred(a, rng);
    line = e.yaw - side * PI / 2 + side * rng.range(-0.25, 0.35); Object.assign(a, { x, z, y: T.heightAt(x, z), yaw: line, scale: 1.08, v: 2.2 }); mouse = rng.range(3, 6); go('trot');
  }
  return {
    get puppet() { return a; }, now() { this.clear(); wait = 0; },
    update(dt) {
      const out = W.season === 1 ? W.night < 0.8 : W.low > 0.4 && W.night < 0.8; if (!a) { if (out && (wait -= dt) < 0) { wait = 5; arrive(); } return; } t += dt; const d = W.away(a); let mode = 'trot', o = { tail: 0.05, curl: 0.05 }; a.lookY = a.lookP = 0; a.roll = damp(a.roll, 0, 8, dt);
      if (state === 'trot') {
        run(W, a, dt, line, 2.7, 3, 0.3); a.go = damp(a.go, 1, 6, dt); a.phase += dt * 11.5; if (d < 9 || (d < 16 && W.you.speed > 7)) { go('look'); } else if ((mouse -= dt) < 0) { mouse = 99; if (W.white && a.dist < 40) go('listen'); else go('look'); }
      } else if (state === 'look') { a.v = damp(a.v, 0, 8, dt); a.go = damp(a.go, 0, 8, dt); stand(W, a, dt); a.lookY = clamp(wrapPi(bearing(a.x, a.z, W.eye.x, W.eye.z) - a.yaw), -1.5, 1.5); a.lookP = 0.05; if (d < 6) { line = bearing(W.you.x, W.you.z, a.x, a.z); go('dash'); } else if (t > 2.4) go('trot'); }
      /** Something is moving under the snow. */
      else if (state === 'listen') { a.v = damp(a.v, 0, 8, dt); a.go = damp(a.go, 0, 8, dt); stand(W, a, dt); a.lookP = -0.55; a.lookR = a.hr = sin(t * 2.4) * 0.45; o.crouch = 0.25 * smooth(1.6, 2.3, t); if (d < 8) go('look'); else if (t > 2.5) { a.hr = 0; go('pounce'); a.x0 = a.x; a.z0 = a.z; } }
      else if (state === 'pounce') { const k = min(1, t / 0.72), s = 2.1; a.x = a.x0 - sin(a.yaw) * s * k; a.z = a.z0 - cos(a.yaw) * s * k; a.y = T.heightAt(a.x, a.z) + W.snow + sin(k * PI) * 1.15 - smooth(0.85, 1, k) * 0.12; a.pitch = lerp(0.85, -1.35, smooth(0.1, 0.95, k)); mode = 'bound'; a.go = 0.4; a.phase = 1.2 + k; if (k >= 1) { go('stuck'); puff(16); } }
      /** Documentary classic. The front half is working. */
      else if (state === 'stuck') { a.y = T.heightAt(a.x, a.z) + W.snow - 0.16; a.pitch = -1.28 + sin(t * 9) * 0.06; mode = 'trot'; a.go = t < 1.9 ? 0.75 : 0.2; a.phase += dt * (t < 1.9 ? 17 : 4); o.tail = 0.2 + sin(t * 7) * 0.3; if (t > 2.7) { puff(8); go('shake'); } }
      else if (state === 'shake') { stand(W, a, dt); a.v = 0; a.go = damp(a.go, 0, 9, dt); a.pitch = damp(a.pitch, 0, 6, dt); a.roll = sin(t * 38) * 0.22 * (1 - smooth(0.7, 1.1, t)); if (t < 0.8 && rng.chance(dt * 12)) puff(2); if (t > 1.1) a.lookY = clamp(wrapPi(bearing(a.x, a.z, W.eye.x, W.eye.z) - a.yaw), -1.5, 1.5); if (t > 3) go('trot'); }
      else { run(W, a, dt, line, 9.5, 5, 0.3); mode = 'bound'; a.go = damp(a.go, 0.9, 8, dt); a.phase += dt * 17; }
      if (a.seen) poseBeast(a, dt, { mode, ...o }); if (a.dist > 85 || (!a.seen && a.dist > 36) || t > 40) this.clear();
    },
    scare(x, z, r) { if (a && state !== 'dash' && dist2(x, z, a.x, a.z) < r * 0.45) { line = bearing(x, z, a.x, a.z); go('dash'); } },
    clear() { W.give(a); a = null; wait = rng.range(25, 60); },
  };
  function puff(n) { G.fx.burst?.({ x: a.x - sin(a.yaw) * 0.4, y: a.y + 0.15, z: a.z - cos(a.yaw) * 0.4, n, kind: 'puff', color: [0.92, 0.95, 1], size: 0.35, grow: 0.8, speed: 1.6, up: 1.3, life: 0.8, alpha: 0.65, gravity: -2.5 }); }
}
