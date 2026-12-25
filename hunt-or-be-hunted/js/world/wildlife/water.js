// Life on and under the water: two loons with a lot of feelings, a raft of mallards, one family outing, a beaver on a deadline, frogs, trout.
import { clamp, damp, dampAngle, lerp, smooth, dist2 } from '../../core/math.js';
import { LAKE } from '../layout.js';
import { feathered, glance, poseBird, fly, takeTrip, ride, settle } from './moves.js';

const { sin, cos, atan2, max, min, PI } = Math;
const bearing = (ax, az, bx, bz) => atan2(ax - bx, az - bz);

/** Paddle toward (x,z). Keeps to water at least `deep` deep, leaves rings behind. Returns the distance left. */
function paddle(W, a, dt, x, z, speed, deep = 0.12, wake = 0.05) {
  const d = dist2(a.x, a.z, x, z), go = d < 0.3 ? 0 : speed; a.v = damp(a.v, go, 1.6, dt); if (d > 0.4) a.yaw = dampAngle(a.yaw, bearing(a.x, a.z, x, z), 1.7 + speed, dt);
  const nx = a.x - sin(a.yaw) * a.v * dt, nz = a.z - cos(a.yaw) * a.v * dt; if (W.T.waterDepthAt(nx, nz) >= deep) { a.x = nx; a.z = nz; } else { a.v *= 0.5; a.stuck = (a.stuck || 0) + dt; }
  a.y = W.level(a.x, a.z) + sin(W.t * 1.7 + a.seed * 20) * 0.006 * a.scale; a.sway = sin(W.t * 1.3 + a.seed * 9) * 0.02;
  if ((a.ring = (a.ring || 0) - dt * (0.4 + a.v)) < 0 && a.dist < 95) { a.ring = 0.62; if (a.v > 0.15) W.ripple(a.x, a.z, wake * (0.6 + a.v * 0.5)); } return d;
}

// ---------------------------------------------------------------- loons
export function loons(W) {
  const { T, rng, eye } = W, pair = []; let song = 3, verse = 0, stretch = 20;
  const deep = (x, z) => (W.you.here ? T.lakeSD(x, z) < -8 && T.waterDepthAt(x, z) > 1.5 : T.lakeSD(x, z) < -2 && T.waterDepthAt(x, z) > 0.3);          // closer in for the title picture
  /** Open water in view. On the title screen that means to the left of the sign, not behind it. */
  function water(min0, max0, wide) { const side = W.you.here ? 0 : 0.2; for (let i = 0; i < 26; i++) { const k = i / 26, a = eye.yaw + side * (1 - k) + rng.range(-1, 1) * lerp(wide, PI, k), r = rng.range(min0, max0 + 40 * k), x = eye.x - sin(a) * r, z = eye.z - cos(a) * r; if (deep(x, z)) return { x, z }; } return null; }
  const stage = () => (W.you.here ? water(24, 44, 0.42) : water(11, 18, 0.16));
  function arrive() {
    const s = stage() || { x: LAKE.x + rng.range(-40, 40), z: LAKE.z + rng.range(-14, 14) }; if (!deep(s.x, s.z)) return;
    for (let i = 0; i < 2; i++) { const a = W.take('loon'); if (!a) return; feathered(a, rng); Object.assign(a, { scale: i ? 1.12 : 1.2, x: s.x + i * 2.4, z: s.z + i * 1.5, yaw: eye.yaw + 1.4, y: 0, state: 'swim', t: 0, gx: s.x, gz: s.z, crane: 0, wait: rng.range(14, 40) }); pair.push(a); }
    if (W.season === 3) { const c = (pair[0].chick = W.take('loon')); if (c) { feathered(c, rng); c.scale = 0.42; c.tint = [0.09, 0.08, 0.075, 1]; c.scl[c.kind.b.head] = 1.5; } }
  }
  const go = (a, state) => { a.state = state; a.t = 0; };
  function plunge(a, scared) { if (a.state === 'under' || a.state === 'dive') return; go(a, 'dive'); a.scared = scared; a.crane = 0; }
  const S = {
    swim(a, dt, i) {
      const lead = pair[0], you = W.away(a); let gx = a.gx, gz = a.gz; if (i && lead.state !== 'under') { gx = lead.x + sin(lead.yaw + 0.7) * 2.6; gz = lead.z + cos(lead.yaw + 0.7) * 2.6; }
      settle(a, dt); a.lean = damp(a.lean, 0, 5, dt); const d = paddle(W, a, dt, gx, gz, i && dist2(a.x, a.z, gx, gz) > 5 ? 1.3 : 0.62, W.you.here ? 1.2 : 0.25); a.roll = a.sway; glance(a, dt, W.you, 0.3);
      if (!i && (d < 1.5 || a.stuck > 1)) { a.stuck = 0; const s = W.you.here ? water(20, 60, 0.5) : stage(); if (s && dist2(s.x, s.z, a.x, a.z) < 50) { a.gx = s.x; a.gz = s.z; } else { a.gx = LAKE.x + rng.range(-60, 60); a.gz = LAKE.z + rng.range(-25, 25); } }
      if (you < 21) { if (!i) W.call('loon', a, 'tremolo'); plunge(a, true); } else if ((a.wait -= dt) < 0) { a.wait = rng.range(26, 60); plunge(a, false); }
      if (a.dist > (W.you.here ? 95 : 30) || (!a.seen && !W.you.here)) a.wait -= dt * 12;                              // goes under, and comes up where somebody can see it
    },
    /** Slips under without a splash, as if somebody had pulled it down by the feet. */
    dive(a, dt) { const t = a.t; a.pitch = -1.15 * smooth(0.1, 0.55, t); a.y = 0.05 * sin(clamp(t / 0.25) * PI) - 0.75 * smooth(0.2, 0.95, t); a.x -= sin(a.yaw) * 0.9 * dt; a.z -= cos(a.yaw) * 0.9 * dt; if (!a.beat0 && t > 0.3) { a.beat0 = true; W.ripple(a.x, a.z, 0.3); } if (t > 0.95) { a.beat0 = false; go(a, 'under'); a.show = false; a.hold = W.you.here ? rng.range(5, 9) + (a.scared ? 3 : 0) : 3; } },
    under(a) {
      if (a.t < a.hold) return; const flee = a.scared && W.you.here; let s = a.dist > 60 || !W.you.here ? stage() : null; for (let i = 0; i < 12 && !s; i++) { const b = flee ? bearing(W.you.x, W.you.z, a.x, a.z) + rng.range(-0.8, 0.8) : rng.range(0, 6.28), r = flee ? rng.range(26, 46) : rng.range(8, 26), x = a.x - sin(b) * r, z = a.z - cos(b) * r; if (deep(x, z) && W.far(x, z) > 24) s = { x, z }; }
      s ||= water(28, 60, 0.6) || { x: a.x, z: a.z }; Object.assign(a, { x: s.x, z: s.z, gx: s.x, gz: s.z, yaw: rng.range(0, 6), show: true, scared: false, v: 0.4 }); go(a, 'rise'); W.ripple(s.x, s.z, 0.35);
    },
    rise(a) { const t = a.t; a.y = lerp(-0.4, 0, smooth(0, 0.45, t)) + 0.05 * sin(clamp((t - 0.3) / 0.5) * PI); a.pitch = 0.35 * (1 - smooth(0.2, 0.8, t)); a.hr = sin(t * 30) * 0.3 * (1 - smooth(0.6, 1.1, t)); if (t > 1.1) go(a, 'swim'); },
    /** Stands up on the water and beats its wings. There is no reason for this. */
    stretch(a, dt) { const k = smooth(0, 0.4, a.t) * (1 - smooth(2, 2.5, a.t)); a.lean = 1.1 * k; a.spread = k > 0.3 ? 1 : 0; a.beat = damp(a.beat, 0.75, 6, dt); a.y = 0.06 * k; if ((a.ring -= dt) < 0) { a.ring = 0.22; W.ripple(a.x, a.z, 0.16); } if (a.t > 2.6) go(a, 'swim'); },
  };
  return {
    update(dt) {
      if (W.season === 1 || dist2(eye.x, eye.z, LAKE.x, LAKE.z) > 330) { if (pair.length) this.clear(); return; } if (!pair.length) arrive(); if (!pair.length) return;
      if ((stretch -= dt) < 0) { stretch = rng.range(22, 50); const a = rng.pick(pair); if (a.state === 'swim') go(a, 'stretch'); }
      // One of them wails. The other one answers, eventually.
      if ((song -= dt) < 0) { const a = pair[verse % 2]; if (a.state === 'swim') { W.call('loon', a, verse > 1 && rng.chance(0.4) ? 'yodel' : 'wail'); a.singing = 2.4; } verse++; song = verse % 2 ? rng.range(2.6, 3.6) : lerp(rng.range(30, 60), rng.range(12, 24), max(W.low, W.night, W.G.env.mist * 0.6)); }
      pair.forEach((a, i) => { a.t += dt; a.singing = max(0, (a.singing || 0) - dt); a.crane = damp(a.crane, a.singing > 0 ? 0.5 : 0, 4, dt); if (a.singing > 0) a.lookP = 0.28; S[a.state](a, dt, i); if (a.seen) poseBird(a, dt); });
      const m = pair[0], c = m.chick; if (c) { c.show = m.state === 'swim'; c.x = m.x + sin(m.yaw) * 0.05; c.z = m.z + cos(m.yaw) * 0.05; c.y = m.y + 0.135 * m.scale; c.yaw = m.yaw + 0.3; glance(c, dt, null); settle(c, dt); if (c.seen) poseBird(c, dt); }
    },
    scare(x, z, r) { for (const a of pair) if (a.state === 'swim' && dist2(x, z, a.x, a.z) < r * 0.7) { if (a === pair[0]) W.call('loon', a, 'tremolo'); plunge(a, true); } },
    clear() { for (const a of pair) { W.give(a.chick); W.give(a); } pair.length = 0; song = 3; verse = 0; }, pair,
  };
}

// ---------------------------------------------------------------- mallards
export function ducks(W) {
  const { T, rng, eye } = W, raft = []; const c = { x: 0, z: 0, mode: 'raft', t: 0, orbit: 0, side: 1 }; let retry = 0;
  const pond = (x, z) => { const d = T.waterDepthAt(x, z); return d > 0.25 && d < 2.4 && Math.abs(T.waterHeightAt(x, z)) < 0.05 && T.waterDepthAt(x + 2.5, z) > 0.12 && T.waterDepthAt(x - 2.5, z) > 0.12 && T.waterDepthAt(x, z + 2.5) > 0.12 && T.waterDepthAt(x, z - 2.5) > 0.12; };
  function find(lo, hi) { return W.place({ min: lo, max: hi, cone: 0.6, tries: 40, ok: (x, z) => pond(x, z) && W.far(x, z) > lo * 0.8 }); }
  function arrive() {
    const s = W.you.here ? find(19, 70) : find(13, 26); if (!s) return; Object.assign(c, { x: s.x, z: s.z, mode: 'raft', t: 0 });
    const n = Math.round(lerp(4, 9, W.many)); for (let i = 0; i < n; i++) { const a = W.take('duck'); if (!a) break; feathered(a, rng); const hen = i % 3 === 1; if (hen) a.tint = [0.2, 0.135, 0.08, 0.92]; const r = 0.8 + i * 0.35, g = i * 2.4; Object.assign(a, { hen, scale: rng.range(1, 1.12), x: s.x + cos(g) * r, z: s.z + sin(g) * r, y: 0, yaw: rng.range(0, 6.28), state: 'swim', t: 0, gx: s.x, gz: s.z, wait: rng.range(2, 14), delay: 0, ox: cos(g) * (1.5 + i * 0.7), oz: sin(g) * (1.5 + i * 0.7), oy: rng.range(-2, 2), ground: 0 }); raft.push(a); }
  }
  const go = (a, s) => { a.state = s; a.t = 0; };
  /** Everybody leaves at once, loudly, in slightly different directions. */
  function flush(x, z) {
    if (c.mode !== 'raft') return; c.mode = 'air'; c.t = 0; c.side = rng.sign(); const from = bearing(x, z, c.x, c.z); c.dir = from + rng.range(-0.5, 0.5); c.land = null; W.call('duck', raft[0], 'flush');
    for (const a of raft) { if (a.state === 'fly') continue; go(a, 'startle'); a.delay = rng.range(0, 0.4); a.dir = c.dir + rng.range(-0.5, 0.5); }
  }
  const S = {
    swim(a, dt) {
      settle(a, dt); a.lean = damp(a.lean, 0, 6, dt); const d = paddle(W, a, dt, a.gx, a.gz, 0.4, 0.14, 0.035); a.roll = a.sway; glance(a, dt, W.you, 0.4);
      if (d < 0.5 || a.stuck > 1.2) { a.stuck = 0; const r = rng.range(1, 6), g = rng.range(0, 6.28), x = c.x + cos(g) * r, z = c.z + sin(g) * r; if (T.waterDepthAt(x, z) > 0.2) { a.gx = x; a.gz = z; } }
      if ((a.wait -= dt) < 0) { a.wait = rng.range(5, 18); go(a, T.waterDepthAt(a.x, a.z) < 1.4 && rng.chance(0.75) ? 'dabble' : 'shake'); }
    },
    /** Bottom up. Nature's most dignified animal. */
    dabble(a, dt) { const n = 3.4 + a.seed * 2, k = smooth(0, 0.35, a.t) * (1 - smooth(n - 0.4, n, a.t)); a.pitch = -1.45 * k + sin(a.t * 5) * 0.08 * k; a.y = -0.03 * k; a.flick = sin(a.t * 14) * 0.2 * k; if ((a.ring -= dt) < 0) { a.ring = 0.8; W.ripple(a.x, a.z, 0.07); } if (a.t > n) { a.flick = 0; go(a, 'swim'); } },
    shake(a) { const k = sin(clamp(a.t / 1.4) * PI); a.lean = 0.95 * k; a.spread = k > 0.25 ? 1 : 0; a.beat = 0.8; if (a.t > 1.5) go(a, 'swim'); },
    startle(a, dt) {
      if (a.t < a.delay) return; if (!a.aloft) { a.aloft = true; a.vy = rng.range(4, 5.4); a.v = 2.5; a.pitch = 0.9; W.G.fx.splash?.(a.x, a.y, a.z, 0.35); W.ripple(a.x, a.z, 0.4); }
      a.spread = 1; a.beat = 1; a.flare = damp(a.flare, 0, 3, dt); a.yaw = dampAngle(a.yaw, a.dir, 5, dt); a.v = damp(a.v, 9, 1.6, dt); a.vy = damp(a.vy, 2.6, 1.6, dt); a.x -= sin(a.yaw) * a.v * dt; a.z -= cos(a.yaw) * a.v * dt; a.y += a.vy * dt; a.pitch = damp(a.pitch, 0.35, 2, dt); if (a.t - a.delay > 1.5) { a.aloft = false; go(a, 'fly'); }
    },
    fly(a, dt) {
      const L = c.land; if (L) { const d = dist2(a.x, a.z, L.x + a.ox, L.z + a.oz); fly(a, dt, L.x + a.ox, max(0.6, min(16, d * 0.2)), L.z + a.oz, d < 40 ? 10 : 14, { turn: 1.7, sink: 6 }); if (d < 15 && a.y < 5.5) { takeTrip(a, { x: L.x + a.ox * 0.6, y: W.level(L.x, L.z), z: L.z + a.oz * 0.6 }, { speed: 9, lift: 0 }); go(a, 'land'); } else if (a.t > 26) go(a, 'gone'); return; }
      c.orbit += (dt * c.side * 0.2) / raft.length; const g = c.dir + c.orbit, r = 42; fly(a, dt, c.x - sin(g) * r + a.ox * 0.8, 15 + a.oy + a.ground, c.z - cos(g) * r + a.oz * 0.8, 14.5, { turn: 1.5, climb: 5 }); a.ground = damp(a.ground, max(0, T.heightAt(a.x, a.z)), 0.6, dt);
    },
    /** Feet first, like a waterskier who has let go of the rope. */
    land(a, dt) { if (a.trip) { if (ride(a, dt)) { a.v = 4.2; W.G.fx.splash?.(a.x, a.y, a.z, 0.4); W.ripple(a.x, a.z, 0.5); } a.flare = max(a.flare, 0.6); return; } a.v = damp(a.v, 0, 1.8, dt); const x = a.x - sin(a.yaw) * a.v * dt, z = a.z - cos(a.yaw) * a.v * dt; if (T.waterDepthAt(x, z) > 0.15) { a.x = x; a.z = z; } a.y = W.level(a.x, a.z); a.pitch = 0.3 * clamp(a.v / 3); settle(a, dt); if ((a.ring -= dt) < 0) { a.ring = 0.12; W.ripple(a.x, a.z, 0.12 * a.v); } if (a.v < 0.4) { a.gx = a.x; a.gz = a.z; go(a, 'swim'); } },
    gone(a, dt) { fly(a, dt, c.x - sin(c.dir) * 400, 40, c.z - cos(c.dir) * 400, 15); },
  };
  return {
    update(dt) {
      if (W.season === 1) { if (raft.length) this.clear(); return; } if (!raft.length) { if ((retry -= dt) < 0) { retry = 2.5; arrive(); } if (!raft.length) return; }
      c.t += dt; const you = W.far(c.x, c.z); if (c.mode === 'raft') { if (you < 14 || (you < 24 && W.you.wet && W.you.speed > 2) || (you < 26 && W.you.speed > 8)) flush(W.you.x, W.you.z); else if (dist2(c.x, c.z, eye.x, eye.z) > 150 && !raft.some((a) => a.seen)) { this.clear(); return; } }
      else if (!c.land && c.t > 9) { const s = find(30, 95); if (s) { c.land = s; for (const a of raft) if (a.state === 'fly') a.t = 0; } else if (c.t > 24) { for (const a of raft) if (a.state === 'fly') go(a, 'gone'); if (c.t > 40) { this.clear(); return; } } } else if (c.land && raft.every((a) => a.state === 'swim' || a.state === 'dabble' || a.state === 'gone')) { c.x = c.land.x; c.z = c.land.z; c.mode = 'raft'; c.t = 0; c.orbit = 0; }
      for (const a of raft) { a.t += dt; S[a.state](a, dt); if (a.seen) poseBird(a, dt); }
    },
    scare(x, z, r) { if (raft.length && dist2(x, z, c.x, c.z) < r) flush(x, z); },
    clear() { for (const a of raft) W.give(a); raft.length = 0; c.mode = 'raft'; c.land = null; c.orbit = 0; }, raft, c,
  };
}

// ---------------------------------------------------------------- one hen, six ducklings, no plan
export function brood(W) {
  const { T, rng, eye } = W, line = []; let hen = null, gx = 0, gz = 0, panic = 0, retry = 1;
  const ok = (x, z) => T.waterDepthAt(x, z) > 0.2 && T.waterDepthAt(x, z) < 1.8 && Math.abs(T.waterHeightAt(x, z)) < 0.05;
  function arrive() {
    const s = W.place({ min: 16, max: 60, cone: 0.7, tries: 30, ok: (x, z) => ok(x, z) && W.far(x, z) > 15 }); if (!s) return; hen = W.take('duck'); if (!hen) return; feathered(hen, rng); hen.tint = [0.2, 0.135, 0.08, 0.92]; Object.assign(hen, { scale: 1.1, x: s.x, z: s.z, y: 0, yaw: rng.range(0, 6) }); gx = s.x; gz = s.z;
    for (let i = 0; i < Math.round(lerp(3, 6, W.many)); i++) { const a = W.take('duck'); if (!a) break; feathered(a, rng); a.tint = [0.42, 0.3, 0.1, 0.8]; a.scale = 0.42; const b = a.kind.b; a.scl[b.head] = 1.45; a.scl[b.tail] = 0.6; a.move(b.head, 0, -0.022, 0.008); Object.assign(a, { x: s.x + sin(hen.yaw) * (i + 1) * 0.32, z: s.z + cos(hen.yaw) * (i + 1) * 0.32, y: 0, yaw: hen.yaw }); line.push(a); }
  }
  return {
    line, get puppet() { return hen; },
    update(dt) {
      if (W.season !== 3) { if (hen) this.clear(); return; } if (!hen) { if ((retry -= dt) < 0) { retry = 3; arrive(); } return; } if (dist2(hen.x, hen.z, eye.x, eye.z) > 120 && !hen.seen) { this.clear(); return; }
      const you = W.away(hen); panic = max(0, panic - dt); if (you < 11 && panic < 1) { if (!panic) W.call('duck', hen, 'worry'); panic = 2.5; }
      if (dist2(hen.x, hen.z, gx, gz) < 0.8 || hen.stuck > 0.7 || (panic && !hen.fled)) { hen.stuck = 0; hen.fled = panic > 0; for (let i = 0; i < 14; i++) { const g = panic ? bearing(W.you.x, W.you.z, hen.x, hen.z) + rng.range(-1, 1) : hen.yaw + rng.range(-1.6, 1.6), r = panic ? 14 : rng.range(4, 12), x = hen.x - sin(g) * r, z = hen.z - cos(g) * r; if (ok(x, z)) { gx = x; gz = z; break; } } } if (!panic) hen.fled = false;
      paddle(W, hen, dt, gx, gz, panic ? 2.6 : 0.42, 0.16, 0.05); settle(hen, dt); glance(hen, dt, W.you, 0.5); if (panic > 0.4) { hen.spread = 0.8; hen.beat = 0.6; } if (hen.seen) poseBird(hen, dt);
      let p = hen; line.forEach((a, i) => { const gap = i ? 0.24 : 0.42, tx = p.x + sin(p.yaw) * gap, tz = p.z + cos(p.yaw) * gap, d = dist2(a.x, a.z, tx, tz); a.stuck = 0; paddle(W, a, dt, tx, tz, clamp(d * 2.6, 0, panic ? 3.6 : 1.1), 0.02, 0.02); a.pitch = sin(W.t * 6 + i * 1.9) * 0.05; settle(a, dt * 0.2); glance(a, dt, null, 0, 0.9); if (a.seen) poseBird(a, dt); p = a; });
    },
    scare(x, z, r) { if (hen && dist2(x, z, hen.x, hen.z) < r * 0.6) panic = 3; },
    clear() { W.give(hen); hen = null; for (const a of line) W.give(a); line.length = 0; },
  };
}

// ---------------------------------------------------------------- beaver
export function beaver(W) {
  const { T, rng, eye, G } = W; let a = null, gx = 0, gz = 0, state = 'swim', t = 0, wait = 4, hold = 0; const deep = (x, z) => T.waterDepthAt(x, z) > 0.7 && T.waterHeightAt(x, z) < 1;
  function arrive() {
    const s = W.place({ min: 22, max: 75, cone: 0.7, tries: 40, ok: (x, z) => deep(x, z) && W.far(x, z) > 20 }); if (!s) return; a = W.take('beaver'); if (!a) return; const side = eye.yaw + rng.sign() * rng.range(1.1, 1.9); let r = 60; while (r > 8 && !deep(s.x - sin(side) * r, s.z - cos(side) * r)) r -= 4;
    Object.assign(a, { scale: 1.15, x: s.x, z: s.z, y: 0, yaw: side, v: 0.9, towing: rng.chance(0.75) }); gx = s.x - sin(side) * r; gz = s.z - cos(side) * r; state = 'swim'; t = 0;
  }
  /** One flat, enormous smack. Then nobody was ever here. */
  function slap() { state = 'slap'; t = 0; a.towing = false; }
  return {
    get puppet() { return a; }, get state() { return state; },
    update(dt) {
      const out = W.season !== 1 && max(W.low, W.night) > 0.4; if (!a) { if (out && (wait -= dt) < 0) { wait = 9; arrive(); } return; } t += dt; const b = a.kind.b, k = W.t;
      if (state === 'swim') {
        const d = paddle(W, a, dt, gx, gz, 0.95, 0.5, 0.16); a.y -= 0.02; a.pitch = 0.04 + sin(k * 3.1) * 0.012; if (W.away(a) < 15 && W.you.speed > 0.8) slap(); else if (d < 1.2 || a.stuck > 0.8 || (d > 1 && dist2(a.x, a.z, eye.x, eye.z) > 130)) { state = 'sink'; t = 0; W.ripple(a.x, a.z, 0.3); }
      } else if (state === 'slap') {
        const up = smooth(0, 0.22, t) * (1 - smooth(0.22, 0.3, t)); a.pitch = -0.35 * smooth(0, 0.3, t) - 0.8 * smooth(0.3, 0.7, t); a.turn(b.tail, -1.25 * up + 0.35 * smooth(0.27, 0.33, t), 0, 0); a.y = -0.9 * smooth(0.34, 1, t);
        if (!a.slapped && t > 0.3) { a.slapped = true; W.call('beaver', a, 'slap'); const x = a.x + sin(a.yaw) * 0.55, z = a.z + cos(a.yaw) * 0.55; G.fx.splash?.(x, 0, z, 1.15); W.ripple(x, z, 1); } if (t > 1) { state = 'under'; t = 0; a.show = false; hold = 14; }
      } else if (state === 'sink') { a.pitch = -0.6 * smooth(0, 0.8, t); a.y = -0.8 * smooth(0.1, 1, t); if (t > 1) { state = 'under'; t = 0; a.show = false; hold = 6; } }
      else if (t > hold) { W.give(a); a = null; wait = rng.range(10, 30); return; }
      a.scl[b.branch] = a.towing ? 1 : 0; if (!a.seen) return; a.turn(b.head, 0.12 + sin(k * 0.8) * 0.04, sin(k * 0.5) * 0.25, 0); if (state === 'swim') { a.turn(b.tail, 0.05, sin(k * 2.6) * 0.2, 0); a.turn(b.tail2, 0, sin(k * 2.6 - 0.8) * 0.25, 0); } a.turn(b.branch, -0.05, sin(k * 0.7) * 0.05, sin(k * 1.3) * 0.05);
    },
    scare(x, z, r) { if (a && state === 'swim' && dist2(x, z, a.x, a.z) < r * 0.8) slap(); },
    clear() { W.give(a); a = null; wait = 4; },
  };
}

// ---------------------------------------------------------------- frogs: they were on the bank a moment ago
export function frogs(W) {
  const { T, rng, G } = W, all = []; let wait = 0, croak = 5; const bank = (x, z) => T.waterDepthAt(x, z) < 0.05 && (T.waterDepthAt(x + 1.2, z) > 0.1 || T.waterDepthAt(x - 1.2, z) > 0.1 || T.waterDepthAt(x, z + 1.2) > 0.1 || T.waterDepthAt(x, z - 1.2) > 0.1);
  function sit() {
    const s = W.place({ min: 4, max: 14, cone: 1.1, tries: 9, ok: bank }); if (!s) return; const { x, z } = s;
    for (let i = 0; i < 8; i++) { const h = (i / 8) * 6.28 + rng.next() * 0.5, wx = x - sin(h) * 1.25, wz = z - cos(h) * 1.25; if (T.waterDepthAt(wx, wz) > 0.1) { const a = W.take('frog'); if (!a) return; Object.assign(a, { x, z, y: T.heightAt(x, z), yaw: h + rng.range(-0.4, 0.4), dir: h, scale: rng.range(1.5, 2.1), t: 0, hop: 0, tx: wx, tz: wz }); if (rng.chance(0.4)) a.tint = [0.17, 0.12, 0.05, 0.75]; all.push(a); return; } }
  }
  return {
    all, update(dt) {
      if (W.season < 2 || W.cold) { if (all.length) this.clear(); return; } if ((wait -= dt) < 0) { wait = 0.22; if (all.length < Math.round(6 * W.many)) sit(); }
      if ((croak -= dt) < 0) { croak = rng.range(3, 9) / (0.4 + max(W.dusk, W.night)); const a = all.find((q) => !q.hop && q.seen); if (a) W.call('frog', a, 'croak'); }
      for (let i = all.length - 1; i >= 0; i--) {
        const a = all[i], b = a.kind.b, d = W.away(a); a.t += dt; if (!a.hop && d < 2.9 + a.seed * 1.4) { a.hop = 1; a.t = 0; a.sx = a.x; a.sz = a.z; a.sy = a.y; a.yaw = a.dir; W.call('frog', a, 'jump'); }
        if (a.hop) { const k = a.t / 0.46, w = W.level(a.tx, a.tz), s = smooth(0, 0.3, k); a.x = lerp(a.sx, a.tx, k); a.z = lerp(a.sz, a.tz, k); a.y = lerp(a.sy, w, k) + sin(min(1, k) * PI) * 0.42; a.pitch = lerp(0.7, -0.9, k); a.turn(b.femL, 0, -2.5 * s, 0); a.turn(b.femR, 0, 2.5 * s, 0); a.turn(b.tibL, 0, 2.7 * s, 0); a.turn(b.tibR, 0, -2.7 * s, 0); a.turn(b.metL, 0, -2.6 * s, 0); a.turn(b.metR, 0, 2.6 * s, 0); if (k >= 1) { G.fx.splash?.(a.tx, w, a.tz, 0.16); W.ripple(a.tx, a.tz, 0.28); W.call('frog', a, 'plop'); W.give(a); all.splice(i, 1); continue; } }
        else { const p = max(0, sin(W.t * 2.4 + a.seed * 30)); a.scl[b.head] = 1 + p * 0.02; a.turn(b.head, p * 0.03, 0, 0); if (a.dist > 22) { W.give(a); all.splice(i, 1); } }
      }
    },
    scare() {}, clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

// ---------------------------------------------------------------- trout: mostly rings, now and then the whole fish
export function trout(W) {
  const { T, rng, G } = W; let wait = 2, a = null, t = 0, y0 = 0, len = 1, turn = 1;
  return {
    update(dt) {
      if (W.season === 1) { this.clear(); return; } if ((wait -= dt) < 0) {
        wait = rng.range(1.6, 5) / (0.5 + W.dusk + 0.3 * W.day); const s = W.place({ min: 9, max: 46, cone: 0.7, tries: 5, ok: (x, z) => T.waterDepthAt(x, z) > 0.9 }); if (s) { if (!a && rng.chance(0.16)) { a = W.take('trout'); if (a) { t = 0; y0 = W.level(s.x, s.z); turn = rng.sign(); len = rng.range(0.7, 1.2); Object.assign(a, { x: s.x, z: s.z, y: y0 - 0.2, yaw: rng.range(0, 6.28), scale: rng.range(1.1, 1.7) }); G.fx.splash?.(s.x, y0, s.z, 0.3); W.ripple(s.x, s.z, 0.45); W.call('trout', a, 'jump'); } } else W.ripple(s.x, s.z, rng.range(0.14, 0.3)); }
      }
      if (!a) return; t += dt; const k = t / (0.62 * len), b = a.kind.b; a.x -= sin(a.yaw) * 1.5 * dt; a.z -= cos(a.yaw) * 1.5 * dt; a.y = y0 - 0.15 + sin(min(1, k) * PI) * 0.85 * len; a.pitch = lerp(1.1, -1.2, k); a.roll = turn * k * 1.4; const w = sin(t * 34) * 0.5; a.turn(b.mid, 0, w * 0.7, 0); a.turn(b.tail, 0, w, 0);
      if (k >= 1) { G.fx.splash?.(a.x, y0, a.z, 0.45); W.ripple(a.x, a.z, 0.6); W.give(a); a = null; }
    },
    scare() {}, clear() { W.give(a); a = null; },
  };
}
