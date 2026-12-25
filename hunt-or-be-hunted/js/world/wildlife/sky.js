// Overhead: geese going the right way, ravens with an opinion about your work, small birds leaving in a hurry, bats, and an owl that has seen everything.
import { TAU, clamp, damp, dampAngle, lerp, smooth, wrapPi, dist2 } from '../../core/math.js';
import { feathered, glance, poseBird, fly, takeTrip, ride, settle } from './moves.js';

const { sin, cos, atan2, hypot, max, min, abs, PI } = Math;
const bearing = (ax, az, bx, bz) => atan2(ax - bx, az - bz);

// ---------------------------------------------------------------- the V
export function geese(W) {
  const { rng, eye, T } = W, flock = []; let wait = 2.5, honk = 0, lead = null, late = 0;
  /** South in autumn, north in spring, and as near as that allows to straight over whoever is watching: from there it is a letter, from the side it is a line. */
  function arrive() {
    const n = Math.round(lerp(7, 17, W.many)), south = W.season === 2 ? 0 : PI, off = W.you.here ? rng.range(58, 82) : rng.range(85, 125); let dir = south, across = 9;
    for (let i = 0; i < 6; i++) { const d = south + rng.range(-0.95, 0.95), k = abs(sin(d - eye.yaw)); if (k < across) { across = k; dir = d; } }
    // Aim the line at a point in the middle of the view, then back up until the mist has them.
    const px = -sin(dir), pz = -cos(dir), side = wrapPi(eye.yaw - dir) > 0 ? 1 : -1, cx = eye.x - sin(eye.yaw) * off, cz = eye.z - cos(eye.yaw) * off; lead = { x: cx - px * 210, z: cz - pz * 210, y: max(T.heightAt(cx, cz), 0) + rng.range(27, 34), dir, v: 15.5, t: 0, bank: 0.34 * across * side }; late = rng.range(16, 26);
    for (let i = 0; i < n; i++) { const a = W.take('goose'); if (!a) break; feathered(a, rng); const rank = Math.ceil(i / 2), s = i % 2 ? 1 : -1, straggler = i === n - 1; Object.assign(a, { scale: rng.range(1.7, 1.85), rank, s, straggler, bx: s * rank * 2.5, bz: rank * 2.5, jx: 0, jz: 0, yaw: dir, phase: -rank * 0.75, own: rng.range(0, 9) }); flock.push(a); }
  }
  return {
    flock, update(dt) {
      if (!flock.length) { if (!(W.season === 0 || W.season === 2) || W.night > 0.75) return; if ((wait -= dt) < 0) { wait = rng.range(45, 85); arrive(); honk = 1; } return; }
      lead.t += dt; lead.dir += sin(lead.t * 0.17) * 0.012 * dt; lead.x -= sin(lead.dir) * lead.v * dt; lead.z -= cos(lead.dir) * lead.v * dt; const lx = cos(lead.dir), lz = -sin(lead.dir), fx = -sin(lead.dir), fz = -cos(lead.dir); let shown = false;
      if ((honk -= dt) < 0) { honk = rng.range(0.5, 1.7); const a = rng.pick(flock); W.call('geese', a, a.straggler ? 'late' : 'honk'); a.flick = 0; a.honking = 0.3; }
      for (const a of flock) {
        const k = W.t * 0.5 + a.own; let bz = a.bz, bx = a.bx; if (a.straggler) { bz += late; late = max(0, late - dt * 0.55); }         // it will be fine, it has been late before
        a.x = lead.x + lx * (bx + sin(k) * 0.35) - fx * (bz + cos(k * 0.8) * 0.4); a.z = lead.z + lz * (bx + sin(k) * 0.35) - fz * (bz + cos(k * 0.8) * 0.4); a.y = lead.y + a.bx * lead.bank + sin(k * 0.7) * 0.5 + sin(lead.t * 0.4 - a.rank * 0.3) * 0.8 - (a.straggler ? min(6, late * 0.25) : 0);
        a.yaw = lead.dir; a.roll = sin(k * 1.3) * 0.05; a.spread = 1; a.air = 1; a.beat = a.straggler && late > 2 ? 1.25 : 0.9; a.lookY = a.straggler ? 0 : sin(k * 0.6) * 0.25; a.honking = max(0, (a.honking || 0) - dt); a.lookP = a.honking * 0.6; if (a.seen) { shown = true; poseBird(a, dt * (a.straggler && late > 2 ? 1.35 : 1)); }
      }
      if (lead.t > 14 && (!shown || lead.t > 40) && hypot(lead.x - eye.x, lead.z - eye.z) > 150) this.clear();
    },
    /** Test and title helper: send one over now. */
    now() { this.clear(); wait = 0; }, scare() {}, clear() { for (const a of flock) W.give(a); flock.length = 0; },
  };
}

// ---------------------------------------------------------------- ravens
export function ravens(W) {
  const { rng, eye, T } = W, pair = []; let talk = 6, next = 0; const go = (a, s) => { a.state = s; a.t = 0; }, him = { x: 0, y: 0, z: 0, up: false };
  function arrive() { for (let i = 0; i < 2; i++) { const a = W.take('raven'); if (!a) return; feathered(a, rng); const g = rng.range(0, TAU), x = eye.x - sin(g) * 70, z = eye.z - cos(g) * 70; Object.assign(a, { scale: 1.15, i, x, z, y: T.heightAt(x, z) + 30, yaw: g + PI, v: 9, state: 'soar', t: 0, orbit: rng.range(0, TAU), side: i ? 1 : -1, air: 1 }); pair.push(a); } }
  /** Where the man of the moment is: his middle while he is a heap, the top of his head once he is up. False when there is nobody left to laugh at. */
  function find(rec) { const m = rec.actor, b = m.body; if (m.removed || (!b && !m.alive)) return false; him.up = !b; him.x = b ? b.com.x : m.pos.x; him.z = b ? b.com.z : m.pos.z; him.y = b ? b.com.y : m.pos.y + 1.7; return true; }
  /** On his chest, facing his face. */
  function chest(b) { const p = b.p, x = lerp(p[3], p[6], 0.3), z = lerp(p[5], p[8], 0.3); return { x, z, y: max(p[4], p[7]) + 0.13, yaw: bearing(x, z, p[0], p[2]) }; }
  const S = {
    /** Wide lazy circles over wherever things are happening, with the odd roll for the look of it. */
    soar(a, dt) {
      a.orbit += dt * a.side * 0.3; const r = 20 + a.i * 9 + sin(W.t * 0.21 + a.i) * 6, cx = eye.x - sin(eye.yaw) * 26, cz = eye.z - cos(eye.yaw) * 26; fly(a, dt, cx + cos(a.orbit) * r, max(T.heightAt(cx, cz), 0) + 19 + a.i * 6 + sin(W.t * 0.3 + a.i * 2) * 5, cz + sin(a.orbit) * r, 8.5, { turn: 1.2 });
      if (a.spin > 0) a.spin = a.spin > TAU ? 0 : a.spin + dt * 7; else if (rng.chance(dt * 0.03)) a.spin = 0.01;
      if (a.t > 26 + a.i * 13 && W.day > 0.3 && rng.chance(dt * 0.12)) { const t = W.tree(14, 60, (q) => q.h > 7); if (t) { a.perch = { x: t.x, z: t.z, y: t.y + t.h * 0.985, yaw: a.yaw }; go(a, 'come'); } }
    },
    come(a, dt) { const p = a.perch; if (a.trip) { if (ride(a, dt)) { go(a, 'sit'); a.stay = rng.range(9, 20); a.says = rng.range(0.5, 1); } return; } const d = fly(a, dt, p.x, p.y + min(12, dist2(a.x, a.z, p.x, p.z) * 0.35), p.z, 11, { turn: 2.4, sink: 7, climb: 5 }); if (d < 13) takeTrip(a, p, { speed: 8, lift: 0.4 }); else if (a.t > 14) go(a, 'soar'); },
    sit(a, dt) {
      settle(a, dt); glance(a, dt, W.you, 0.75); caw(a, dt); if ((a.says -= dt) < 0) { a.says = rng.range(6, 14); a.cawing = 0.45; W.call('raven', a, 'caw'); }
      if (a.t > a.stay || W.away(a) < 5.5 || W.night > 0.8) leave(a);
    },
    /** On the way to somebody who is still in the air. */
    dive(a, dt) {
      const rec = a.fan, b = rec.body; if (!find(rec) || a.t > 10) return leave(a); if (a.trip) { if (him.up) { a.trip = null; return go(a, 'halo'); } if (ride(a, dt)) { go(a, 'stand'); a.says = 0.9; a.stay = rng.range(15, 24); W.call('raven', a, 'laugh'); W.G.events.emit('wild:mock', { kind: 'raven', actor: rec.actor }); } return; }
      const d = fly(a, dt, him.x, him.y + clamp(dist2(a.x, a.z, him.x, him.z) * 0.3, 2.4, 9), him.z, 19, { turn: 3.6, sink: 15, climb: 8 }), heap = rec.done && !him.up && !b.stuck && b.inWater < 0.1;
      if (heap && !a.i && d < 13) takeTrip(a, chest(b), { speed: 11, lift: 0.3 }); else if (d < 5 && (a.i || (rec.done && !heap))) go(a, 'halo');
    },
    /** On top of him, telling him about it. */
    stand(a, dt) {
      if (!find(a.fan)) return leave(a); if (him.up) { a.v = 3; a.vy = 3.5; return go(a, 'halo'); } const c = chest(a.fan.body), p = a.fan.body.p; settle(a, dt); a.x = damp(a.x, c.x, 9, dt); a.z = damp(a.z, c.z, 9, dt); a.hop = max(0, (a.hop || 0) - dt); a.y = c.y + sin((a.hop / 0.32) * PI) * 0.13; a.yaw = dampAngle(a.yaw, c.yaw, 5, dt);
      him.x = p[0]; him.y = p[1]; him.z = p[2]; glance(a, dt, him, 1); caw(a, dt); if ((a.says -= dt) < 0) { a.says = rng.range(1, 2.3); a.cawing = 0.45; if (rng.chance(0.4)) a.hop = 0.32; W.call('raven', a, 'heckle'); }
      if (a.t > a.stay || W.away(a) < 2.6 || W.night > 0.9) leave(a);
    },
    /** Round and round his head, like in the cartoons, except that these are real and will remember him. */
    halo(a, dt) {
      if (!find(a.fan) || a.t > 11 + a.i || W.away(him) > 75) return leave(a); const other = pair[1 - a.i]; if (a.i && other?.state === 'halo') a.orbit = other.orbit + PI; else a.orbit += 2.5 * dt; const r = 1.55 + (a.i ? 0.25 : 0), x0 = a.x, z0 = a.z, k = 1 - Math.exp(-lerp(2, 8, smooth(0, 1.2, a.t)) * dt);
      a.x += (him.x + cos(a.orbit) * r - a.x) * k; a.z += (him.z + sin(a.orbit) * r - a.z) * k; a.y = damp(a.y, him.y + (him.up ? 0.75 : 2.1) + sin(W.t * 1.9 + a.i * 2) * 0.16, 3, dt); const vx = a.x - x0, vz = a.z - z0; if (hypot(vx, vz) > 0.3 * dt) a.yaw = dampAngle(a.yaw, atan2(-vx, -vz), 9, dt);
      a.v = 4.5; a.vy = 0; a.spread = 1; a.beat = damp(a.beat, 0.95, 5, dt); a.flare = damp(a.flare, 0.12, 4, dt); a.pitch = damp(a.pitch, 0.1, 5, dt); a.roll = damp(a.roll, -0.62, 5, dt); a.lookY = -0.5; a.lookP = -0.2; if ((a.says -= dt) < 0) { a.says = rng.range(1.8, 3.6); W.call('raven', a, 'heckle'); }
    },
  };
  /** The body language of one caw. */
  function caw(a, dt) { a.lean = damp(a.lean, a.cawing > 0 ? -0.3 : 0, 9, dt); a.cawing = max(0, (a.cawing || 0) - dt); a.crane = a.cawing > 0 ? 0.35 : 0; a.puff = a.cawing; }
  function leave(a) { if (a.fan) { a.fan = null; next = W.t + rng.range(8, 26); } a.trip = null; a.lean = a.crane = a.puff = 0; a.vy = 3; a.v = 4; a.spread = 1; go(a, 'soar'); }
  return {
    pair, update(dt) {
      if (W.night > 0.85) { if (pair.length && pair.every((a) => a.dist > 60 || !a.seen)) this.clear(); if (!pair.length) return; } if (!pair.length) arrive();
      if ((talk -= dt) < 0) { talk = rng.range(9, 24); const a = rng.pick(pair); if (a?.state === 'soar') W.call('raven', a, 'caw'); }
      for (const a of pair) { a.t += dt; const d = dist2(a.x, a.z, eye.x, eye.z); if (d > 190 && a.state !== 'soar') leave(a); if (d > 260) { const g = eye.yaw + PI + rng.range(-1, 1); Object.assign(a, { trip: null, x: eye.x - sin(g) * 60, z: eye.z - cos(g) * 60, y: eye.y + 25 }); } S[a.state](a, dt); if (a.state !== 'soar') a.spin = 0; if (a.seen) poseBird(a, dt); }
    },
    /** Somebody has just left the ground. This is the best part of their day. Not every time, or it stops being. */
    audience(rec) { if (W.t < next || W.night > 0.8 || !rec.body || dist2(rec.x, rec.z, eye.x, eye.z) > 60) return; for (const a of pair) { if (a.fan || a.dist > 90) continue; if (a.state === 'sit') { a.v = 5; a.vy = 4; } Object.assign(a, { fan: rec, trip: null, says: 1 + a.i }); go(a, 'dive'); } },
    scare(x, z, r, why) { if (why !== 'launch' && why !== 'shot') for (const a of pair) if ((a.state === 'sit' || a.state === 'stand') && dist2(x, z, a.x, a.z) < r * 0.5) leave(a); },
    clear() { for (const a of pair) W.give(a); pair.length = 0; next = 0; },
  };
}

// ---------------------------------------------------------------- twenty small brown birds, one opinion
export function finches(W) {
  const { rng, eye, T } = W, flock = []; let t = 0, wait = 18; const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; let goal = null, cool = 0;
  /** Out of the crown of a tree, all at once. */
  function burst(tree, ax, az) {
    if (flock.length || cool > 0) return; const n = Math.round(lerp(8, 22, W.many)), h = min(9, tree.h * 0.6); t = 0; const away = bearing(ax, az, tree.x, tree.z) + rng.range(-0.7, 0.7); Object.assign(c, { x: tree.x, y: tree.y + h, z: tree.z, vx: -sin(away) * 7, vy: 3, vz: -cos(away) * 7 }); goal = null;
    for (let i = 0; i < n; i++) { const a = W.take('finch'); if (!a) break; Object.assign(a, { scale: rng.range(1.1, 1.35), x: tree.x + rng.range(-1.6, 1.6), y: tree.y + h * rng.range(0.55, 1.1), z: tree.z + rng.range(-1.6, 1.6), u: c.vx * 0.5 + rng.range(-3, 3), v: rng.range(1, 5), w: c.vz * 0.5 + rng.range(-3, 3), ph: rng.range(0, 9), ox: rng.range(-3.2, 3.2), oy: rng.range(-1.5, 1.5), oz: rng.range(-3.2, 3.2), gl: 0 }); flock.push(a); } W.call('finch', c, 'burst');
  }
  return {
    flock, burst, update(dt) {
      cool -= dt; if (!flock.length) { if (W.night > 0.7) return; if ((wait -= dt) < 0) { wait = rng.range(30, 70); const q = W.tree(24, 70, (k) => k.h > 5); if (q) burst(q, q.x + rng.range(-5, 5), q.z + rng.range(-5, 5)); } return; }
      t += dt; if (!goal || t > 6) { const q = W.tree(35, 95, (k) => k.h > 5); if (q) { goal = { x: q.x, y: q.y + min(9, q.h * 0.6), z: q.z }; if (t > 6) t = 2; } } const g = goal || { x: c.x + c.vx * 3, y: c.y, z: c.z + c.vz * 3 };
      const swirl = t < 2.4 ? 1 - t / 2.4 : 0, dx = g.x - c.x, dy = g.y + min(9, hypot(dx, g.z - c.z) * 0.2) - c.y, dz = g.z - c.z, d = hypot(dx, dy, dz) || 1, v = 11; c.vx = damp(c.vx, (dx / d) * v + -c.vz * swirl * 0.9 + sin(W.t * 1.1) * 3, 1.5, dt); c.vz = damp(c.vz, (dz / d) * v + c.vx * swirl * 0.9 + cos(W.t * 1.3) * 3, 1.5, dt); c.vy = damp(c.vy, clamp(dy, -4, 4), 1.5, dt); c.x += c.vx * dt; c.y = max(T.heightAt(c.x, c.z) + 2.5, c.y + c.vy * dt); c.z += c.vz * dt;
      const tight = clamp(hypot(g.x - c.x, g.z - c.z) / 14, 0.25, 1); for (let i = flock.length - 1; i >= 0; i--) {
        const a = flock[i], s = sin(W.t * 1.7 + a.ph), q = cos(W.t * 1.3 + a.ph); a.u += ((c.x + (a.ox + s) * tight - a.x) * 9 + (c.vx - a.u) * 3.5) * dt; a.v += ((c.y + (a.oy + q * 0.6) * tight - a.y) * 9 + (c.vy - a.v) * 3.5) * dt; a.w += ((c.z + (a.oz + q) * tight - a.z) * 9 + (c.vz - a.w) * 3.5) * dt; a.x += a.u * dt; a.y += a.v * dt; a.z += a.w * dt;
        const y0 = a.yaw; a.yaw = dampAngle(a.yaw, atan2(-a.u, -a.w), 9, dt); a.roll = clamp(wrapPi(a.yaw - y0) / (dt || 1) * 0.22, -1.1, 1.1); a.pitch = atan2(a.v, hypot(a.u, a.w) + 1) * 0.8; if (a.seen) { const b = a.kind.b, on = sin(W.t * 5 + a.ph * 3) > -0.35, f = on ? sin(W.t * 78 + a.ph * 5) * 0.95 : 0.05, fold = on ? 0 : 1.25; a.turn(b.armR, 0, -fold, f); a.turn(b.armL, 0, fold, -f); }
        if (goal && dist2(a.x, a.z, g.x, g.z) < 1.8 && abs(a.y - g.y) < 3 && t > 1.5) { W.give(a); flock.splice(i, 1); }
      }
      if (t > 22 || dist2(c.x, c.z, eye.x, eye.z) > 160) this.clear(); if (!flock.length) { cool = 6; goal = null; }
    },
    scare(x, z, r, why) { if (flock.length || W.night > 0.7) return; const q = W.nearTree(x, z, min(r * 0.6, 26), (k) => k.h > 5 && dist2(k.x, k.z, eye.x, eye.z) < 60); if (q && (why !== 'charge' || rng.chance(0.45))) burst(q, x, z); },
    clear() { for (const a of flock) W.give(a); flock.length = 0; goal = null; },
  };
}

// ---------------------------------------------------------------- bats
export function bats(W) {
  const { rng, eye, T } = W, all = [];
  return {
    all, update(dt) {
      const out = W.season !== 1 && W.dusk > 0.75 - W.night, n = out ? Math.round(lerp(3, 7, W.many)) : 0;
      while (all.length < n) { const a = W.take('bat'); if (!a) break; const g = rng.range(0, TAU); Object.assign(a, { x: eye.x + cos(g) * 24, z: eye.z + sin(g) * 24, y: eye.y + rng.range(3, 7), scale: rng.range(1, 1.3), yaw: g, own: rng.range(0, 99), v: 7, veer: 0, dart: 0, ph: 0 }); all.push(a); } if (all.length > n && all.length) { const i = all.findIndex((a) => a.dist > 30 || !a.seen); if (i >= 0) W.give(all.splice(i, 1)[0]); }
      for (const a of all) {
        if ((a.dart -= dt) < 0) { a.dart = rng.range(0.15, 0.7); const home = bearing(a.x, a.z, eye.x - sin(eye.yaw) * 9, eye.z - cos(eye.yaw) * 9), far = dist2(a.x, a.z, eye.x, eye.z); a.veer = far > 17 ? clamp(wrapPi(home - a.yaw) * 2, -5, 5) : rng.range(-5.5, 5.5); a.ty = max(T.heightAt(a.x, a.z), 0) + rng.range(2.8, 8); }
        a.yaw += a.veer * dt; a.v = damp(a.v, rng.range(5, 9), 3, dt); a.x -= sin(a.yaw) * a.v * dt; a.z -= cos(a.yaw) * a.v * dt; a.y = damp(a.y, a.ty, 1.6, dt) + sin(W.t * 23 + a.own) * 0.02; a.roll = damp(a.roll, clamp(a.veer * 0.2, -0.9, 0.9), 9, dt); if (!a.seen) continue;
        a.ph += dt * (62 + sin(W.t * 3 + a.own) * 20); const b = a.kind.b, s = sin(a.ph), q = cos(a.ph), f = 0.85 * s + 0.15, h = -0.5 * q, k = max(0, q) * 0.7; a.turn(b.armR, 0.2 * q, 0.1 - k * 0.3, f); a.turn(b.armL, 0.2 * q, -0.1 + k * 0.3, -f); a.turn(b.handR, 0, -k, h); a.turn(b.handL, 0, k, -h);
      }
    },
    scare() {}, clear() { for (const a of all) W.give(a); all.length = 0; },
  };
}

// ---------------------------------------------------------------- owl
export function owl(W) {
  const { rng, T } = W; let a = null, wait = 5, hoot = 6, state = 'sit', t = 0, perch = null;
  /** Its own broken branch comes with it, on the side of the trunk that faces you. */
  function branch(lo, hi) { const q = W.tree(lo, hi, (k) => W.bare(k) && k.r > 0.1); if (!q) return null; const g = bearing(q.x, q.z, W.eye.x, W.eye.z) + rng.range(-0.7, 0.7), r = q.r * 0.8 + 0.36, x = q.x - sin(g) * r, z = q.z - cos(g) * r; return { x, z, y: q.y + rng.range(3, 4.6), yaw: g, tree: q }; }
  function arrive() { perch = branch(11, 26); if (!perch) return; a = W.take('owl'); if (!a) return; feathered(a, rng); Object.assign(a, perch, { scale: 1.12, head: 0 }); state = 'sit'; t = 0; }
  return {
    get puppet() { return a; },
    update(dt) {
      const out = W.night > 0.45; if (!a) { if (out && (wait -= dt) < 0) { wait = 6; arrive(); } return; } t += dt; const b = a.kind.b, home = W.you.here ? W.you : W.eye;
      if (state === 'sit') {
        settle(a, dt); const to = wrapPi(bearing(a.x, a.z, home.x, home.z) - a.yaw); a.head = damp(a.head, clamp(a.head + wrapPi(to - a.head), -4.2, 4.2), 5, dt); a.lookY = a.head; a.hy = a.head; a.lookP = -0.15 - 0.35 * smooth(9, 3, a.dist); a.lookR = sin(W.t * 0.4 + 1) > 0.75 ? 0.6 : 0;   // it can look at you all the way round, and it will
        if ((hoot -= dt) < 0) { hoot = rng.range(11, 24); W.call('owl', a, 'hoot'); a.puff = 1.4; } a.puff = max(0, a.puff - dt); a.lean = damp(a.lean, a.puff > 0 ? -0.12 : 0, 6, dt);
        const lost = a.dist > 60 || !out || perch.tree?.standing === false; if ((lost && !a.seen) || a.dist > 90) { this.clear(); return; } if (W.away(a) < 4.6 || a.spook || (lost && a.dist < 60)) { a.spook = false; const s = branch(26, 60); state = 'go'; t = 0; a.v = 2; a.vy = -1; perch = s || { x: a.x - sin(a.yaw) * 90, z: a.z - cos(a.yaw) * 90, y: a.y + 12, yaw: a.yaw, gone: true }; }
      } else if (state === 'go') { const d = fly(a, dt, perch.x, t < 1.6 ? T.heightAt(a.x, a.z) + 2.6 : perch.y + min(5, dist2(a.x, a.z, perch.x, perch.z) * 0.12), perch.z, 8.5, { turn: 1.6 }); if (perch.gone && (t > 8 || !a.seen)) { this.clear(); return; } if (d < 9 && !perch.gone) { takeTrip(a, perch, { speed: 6.5, lift: 0.2 }); state = 'land'; } else if (t > 16) { this.clear(); return; } }
      else if (ride(a, dt)) { state = 'sit'; t = 0; a.head = 0; }
      a.scl[b.perch] = state === 'sit' ? 1 : 0; if (a.seen) poseBird(a, dt);
    },
    scare(x, z, r, why) { if (a && state === 'sit' && dist2(x, z, a.x, a.z) < (why === 'ram' ? 7 : r * 0.25)) a.spook = true; },
    clear() { W.give(a); a = null; wait = 8; },
  };
}
