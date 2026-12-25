// Hitting things with your face. Charge / swipe / kick contacts, launches, tracking distances, bowling, bullets.
import { clamp, wrapPi, fwdX, fwdZ, dist2, yawTo } from '../core/math.js';
import { KNEE } from './player.js';

const TOSS_BEFORE = 0.26, TOSS_AFTER = 0.34;     // real seconds around impact in which a click becomes an ANTLER TOSS
/** Bonuses stack up fast. This keeps the hundredth one worth having without throwing people out of the valley. */
const lift = (k) => (k <= 1 ? k : 1 + (k - 1) / (1 + (k - 1) * 0.45));
export function createCombat(G) {
  const P = G.player, bullets = [], launches = [], hitSet = new Set(); let combo = 0, comboT = 0, toss = null, bumpCool = 0, clicks = 0, clickAt = -9;
  const C = { launches, bullets, combo: 0, last: null, lift };
  const E = G.events;
  E.on('player:charge:start', () => { hitSet.clear(); clicks = 0; clickAt = -9; }); E.on('player:swipe', () => { hitSet.clear(); sw = 0.2; }); E.on('player:kick', () => { hitSet.clear(); kk = 0.16; }); let sw = 0, kk = 0;

  // ---- help: nobody's first charge goes where they meant it to ----
  /** Until the first person has left the ground, everything he tries turns into a proper charge at somebody. */
  const green = () => !G.save.data.seen.did?.launch;
  /** The person most nearly in front, within `wide` radians and `far` metres. -> {off, d} or null */
  function ahead(yaw, wide, far, clear = false) { let best = null; for (const a of G.actors) { if (!a.launchable || !a.alive || a.launchedAt || a.intangible || a.perched || a.kind === 'goose') continue; const d = dist2(a.pos.x, a.pos.z, P.pos.x, P.pos.z), off = wrapPi(yawTo(P.pos.x, P.pos.z, a.pos.x, a.pos.z) - yaw); if (d > 1.5 && d < far && Math.abs(off) < (best ? Math.abs(best.off) : wide) && !(clear && G.colliders.raycast(P.pos.x, P.pos.y + 1.2, P.pos.z, (a.pos.x - P.pos.x) / d, (a.pos.y - P.pos.y) / d, (a.pos.z - P.pos.z) / d, d - 1, { r: 0.6 }))) best = { off, d }; } return best; }
  /** How far a charge of this power has to carry him. */
  C.runUp = (power) => { const q = G.fight?.prey(); if (q) return { power: Math.max(power, 0.4), far: q.d + 3 }; const a = green() && ahead(P.yaw, 0.7, 42, true); return a ? { power: Math.max(power, 0.6), far: a.d + 4 } : { power, far: 0 }; };
  /** A tap from too far away to reach anybody counts as a charge for as long as he is new to this. */
  C.eager = () => { const q = G.fight?.prey(); if (q) return q.d > 3; const a = green() && ahead(P.yaw, 0.7, 42, true); return !!a && a.d > 3.4; };
  /** Which way a charge drifts: a hair toward whoever is nearly in line. lead = the eyes go along. */
  C.pull = (yaw) => { const q = G.fight?.prey(yaw); if (q) return { off: q.off, lead: true }; if (G.fight?.phase) return { off: 0, lead: false }; const g = green(), a = ahead(yaw, g ? 0.7 : G.input.device === 'mouse' ? 0.09 : 0.15, g ? 42 : 16, g); return { off: a ? a.off : 0, lead: g }; };

  /** Central hit entry. The target's onHit(hit) may return {absorb:true} to shrug it off, or {launch:false} to handle it itself. */
  C.hit = (a, h) => {
    if (!a.alive && !a.launchedAt) return null; h.by ??= P; const res = a.onHit?.(h) || {}; if (res.absorb) { E.emit('hit', { target: a, hit: h, absorbed: true }); return res; }
    E.emit('hit', { target: a, hit: h }); if (a.launchable && res.launch !== false) return C.launch(a, h); return res;
  };
  /** Send a launchable actor flying. hit: {power 0..1, dirX, dirZ, kind, perfect, by, up?} */
  C.launch = (a, h) => {
    const m = P.mods, mine = h.by === P; const mass = mine ? Math.pow(P.mass / 380, 0.28) : 1; let v = (7.9 + 6.6 * clamp(h.power, 0, 1.3)) * (mine ? lift(m.launch) : 1) * mass / Math.pow(a.massK || 1, 0.5); if (h.kind === 'kick') v *= m.kick; if (h.perfect) v *= 1.2 * m.toss;
    const ang = h.up ?? (h.perfect ? 0.72 : 0.58) + G.rng.range(-0.05, 0.05); const s = a.pos; const lop = mine && h.kind !== 'kick' && P.antlers.size > 0.2 && P.antlers.left !== P.antlers.right ? (P.antlers.left ? 0.34 : -0.34) : 0; if (lop) { const c = Math.cos(lop), q = Math.sin(lop), x = h.dirX; h.dirX = x * c - h.dirZ * q; h.dirZ = x * q + h.dirZ * c; } const spin = { x: -h.dirZ * (3 + Math.random() * 5) * (Math.random() < 0.75 ? 1 : -1), y: (Math.random() - 0.5) * 8, z: h.dirX * (3 + Math.random() * 5) };
    const rec = { actor: a, name: a.name, kind: h.kind, by: h.by, power: h.power, perfect: !!h.perfect, x: s.x, z: s.z, y: s.y, t: 0, real: G.real, dist: 0, maxH: 0, landing: null, done: false, bowled: 0, sneaky: !!h.sneaky, combo: 0 };
    a.launchedAt = G.time; const body = a.model.ragdoll({ vel: { x: h.dirX * v * Math.cos(ang), y: v * Math.sin(ang), z: h.dirZ * v * Math.cos(ang) }, spin, onContact: (kind, sp, it) => contact(rec, kind, sp, it) }); rec.body = body; a.body = body; launches.push(rec); C.last = rec;
    if (mine) { combo++; comboT = 7 * m.comboTime; rec.combo = combo; C.combo = combo; if (combo > 1) E.emit('combo', { n: combo }); }
    E.emit('launch:start', rec); return rec;
  };
  /** The dock counts as ground to anybody walking on it. Somebody who arrives from above should still be told where he is. */
  const planks = (p) => G.colliders.query(p.x, p.z, 0.5).find((c) => c.hx && c.ref?.landing && p.y > c.y + c.h - 0.2 && p.y < c.y + c.h + 2 && Math.abs((p.x - c.x) * c.c - (p.z - c.z) * c.s) < c.hx && Math.abs((p.x - c.x) * c.s + (p.z - c.z) * c.c) < c.hz);
  function contact(rec, kind, sp, it) {
    const p = rec.body.com; E.emit('body:contact', { rec, kind, speed: sp, x: p.x, y: p.y, z: p.z, it });
    if (rec.landing || rec.t < 0.12) return; if (kind === 'ground') it = planks(p); if (kind === 'stuck') { rec.landing = 'tree'; rec.airT = rec.t; } else if ((kind === 'ground' && !it) || kind === 'water') { rec.landing = kind; rec.airT = rec.t; rec.flight = Math.hypot(p.x - rec.x, p.z - rec.z); E.emit('launch:land', rec); } else if (it?.ref?.landing) { rec.landing = it.ref.landing; rec.airT = rec.t; it.ref.onLand?.(rec); E.emit('launch:land', rec); } else if ((kind === 'building' || kind === 'vehicle') && it && p.y > it.y + it.h - 0.6) { rec.landing = 'roof'; rec.airT = rec.t; E.emit('launch:land', rec); }
  }
  /** Click landed inside the toss window after impact: boost everyone from that impact. */
  function doToss() { for (const r of toss.recs) { r.perfect = true; const b = r.body, k = 0.17 * P.mods.toss; b.push(b.vel.x * k, Math.max(2.2, b.vel.y * 0.3), b.vel.z * k); } E.emit('player:toss', { recs: toss.recs }); P.recoil(0.12); G.slowmo(0.18, 0.28, 0.6); toss = null; }

  function strike(a, kind, power, dirX, dirZ) {
    if (hitSet.has(a)) return; hitSet.add(a); const perfect = kind === 'charge' && clicks === 1 && G.real - clickAt < TOSS_BEFORE; const sneaky = !!a.unaware, debut = a.kind === 'hunter' && green(); if (debut) power = Math.max(power, 1);
    const r = C.hit(a, { kind, power, dirX, dirZ, perfect, sneaky }); const absorbed = r?.absorb; const big = kind === 'charge' || debut;
    if (absorbed) { if (big) { P.bonk(0.7); } return; }
    if (r?.staged) { P.chargeHits++; E.emit('player:hit', { target: a, kind, power, perfect, rec: r.body ? r : null }); if (r.body && kind === 'charge') { if (perfect) E.emit('player:toss', { recs: [r] }); else if (!clicks) { toss ??= { t: G.real, recs: [] }; toss.recs.push(r); } } return; }
    G.hitstop(big ? 85 : 45); P.addShake(big ? 0.95 : 0.45, 0.35); P.recoil(big ? 0.13 : 0.06); G.viewmodel?.impact?.(big ? 1 : 0.5);
    if (r?.body) { if (big || power > 0.6) { G.slowmo(0.2, 0.32, 0.55); P.trackBody(r.body); if (kind === 'charge') { if (perfect) E.emit('player:toss', { recs: [r] }); else if (!clicks) { toss ??= { t: G.real, recs: [] }; toss.recs.push(r); } else E.emit('toss:early', { rec: r }); } } }
    P.chargeHits++; E.emit('player:hit', { target: a, kind, power, perfect, rec: r?.body ? r : null }); if (kind === 'charge' && !P.mods.plow) { P.chargeT = Math.max(P.chargeT, P.chargeDur - 0.5); P.chargeSpeed *= 0.72; }
  }
  /** Is he on top of something low enough to step over? Rotten logs do not survive it. */
  C.hurdle = () => {
    let low = false; for (const it of G.colliders.query(P.pos.x, P.pos.z, P.radius)) {
      const top = it.y + it.h - P.pos.y; if (it.soft || it.kind === 'tree' || it.ref?.thing || top > KNEE || top < 0.05) continue;
      if (P.speed > 6.5 && it.ref?.onRam) { const e = { force: P.speed, nx: fwdX(P.yaw), nz: fwdZ(P.yaw), power: 0.4 }, res = it.ref.onRam(e); if (res?.gaveWay) { P.addShake(0.4, 0.25); E.emit('prop:ram', { it, force: e.force, res }); continue; } }
      low = true;
    } return low;
  };
  /** Called by the player controller when the body touches a solid. */
  C.playerBump = (hit, dt) => {
    const it = hit.it, fast = P.charging || P.speed > 8; if (!fast || P.thrown) return; const vn = -(P.vel.x * hit.nx + P.vel.z * hit.nz); if (vn < 5 || bumpCool > 0) return;
    if (it.kind === 'tree' && it.ref) { const t = it.ref; if (it.r <= 0.135 * P.mods.timber) { G.veg.topple(t, -hit.nx, -hit.nz, P.speed / 12); P.vel.multiplyScalar(0.82); P.addShake(0.5, 0.25); E.emit('tree:smash', { tree: t }); return; } if (vn < P.speed * 0.72) { bumpCool = 0.3; G.veg.shake(t, vn / 25); P.vel.multiplyScalar(0.9); P.addShake(0.35, 0.2); P.recoil(0, (P.vel.x * hit.nz - P.vel.z * hit.nx > 0 ? 0.03 : -0.03)); return; } /* only a shoulder: past it */ G.veg.shake(t, vn / 14); E.emit('tree:ram', { tree: t, force: vn, x: it.x, z: it.z }); if (P.charging || vn > 9) { bumpCool = 0.5; P.bonk(clamp(vn / 13, 0.5, 1.1)); E.emit('player:bonk', { it }); } }
    else { const res = it.ref?.onRam?.({ force: vn, nx: -hit.nx, nz: -hit.nz, power: P.charging ? P.chargePower : 0.4 }); E.emit('prop:ram', { it, force: vn, res }); if (!res?.gaveWay && (P.charging || vn > 9)) { bumpCool = 0.5; P.bonk(clamp(vn / 13, 0.5, 1.1)); E.emit('player:bonk', { it }); } }
  };

  // ---- bullets ----
  /** dir must be unit. spread in radians. kind: bullet | dart | arrow | flash */
  C.fire = ({ from, dir, speed = 230, dmg = 26, by = null, spread = 0, kind = 'bullet' }) => {
    const a = G.rng.range(0, 6.283), s = Math.sqrt(G.rng.next()) * spread; const up = Math.abs(dir.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const rx = dir.y * up[2] - dir.z * up[1], ry = dir.z * up[0] - dir.x * up[2], rz = dir.x * up[1] - dir.y * up[0], rl = Math.hypot(rx, ry, rz) || 1; const X = [rx / rl, ry / rl, rz / rl], Y = [X[1] * dir.z - X[2] * dir.y, X[2] * dir.x - X[0] * dir.z, X[0] * dir.y - X[1] * dir.x]; const ca = Math.cos(a) * s, sa = Math.sin(a) * s; const d = [dir.x + X[0] * ca + Y[0] * sa, dir.y + X[1] * ca + Y[1] * sa, dir.z + X[2] * ca + Y[2] * sa], l = Math.hypot(...d);
    const b = { x: from.x, y: from.y, z: from.z, ox: from.x, oy: from.y, oz: from.z, dx: d[0] / l, dy: d[1] / l, dz: d[2] / l, speed, dmg, by, kind, t: 0, near: false, alive: true }; bullets.push(b); E.emit('bullet:fire', b); return b;
  };
  const sph = [[0, 0.35], [-0.95, 0.72], [-1.95, 0.66]];
  function stepBullet(b, dt) {
    let left = b.speed * dt; while (left > 0 && b.alive) {
      const L = Math.min(left, 14); left -= L; let best = L, what = null;
      const tg = G.terrain.raycast(b.x, b.y, b.z, b.dx, b.dy, b.dz, L); if (tg >= 0 && tg < best) { best = tg; what = 'ground'; }
      const ct = G.colliders.raycast(b.x, b.y, b.z, b.dx, b.dy, b.dz, best, { skip: (it) => b.t < 0.02 && it.kind === 'stand' }); let it = null; if (ct && ct.t < best) { best = ct.t; what = ct.it.kind; it = ct.it; }
      if (P.alive && b.by !== P) for (let i = 0; i < 3; i++) { const [o, r] = sph[i], cx = P.pos.x + fwdX(P.yaw) * o, cz = P.pos.z + fwdZ(P.yaw) * o, cy = i ? P.pos.y + 1.45 * P.scale : P.eye.y; const px = cx - b.x, py = cy - b.y, pz = cz - b.z, t = px * b.dx + py * b.dy + pz * b.dz; if (t < 0 || t > best + r) continue; const d = Math.hypot(px - b.dx * t, py - b.dy * t, pz - b.dz * t); if (d < r) { best = Math.max(0, t - r); what = 'player'; } else if (i === 0 && d < 2.6 && !b.near) { b.near = true; E.emit('bullet:near', { b, d, x: b.x + b.dx * t, y: b.y + b.dy * t, z: b.z + b.dz * t }); } }
      b.x += b.dx * best; b.y += b.dy * best; b.z += b.dz * best;
      if (what) {
        b.alive = false; const pos = { x: b.x, y: b.y, z: b.z };
        if (what === 'player') { const facing = -(b.dx * fwdX(P.yaw) + b.dz * fwdZ(P.yaw)); const guard = facing > 0.6 && ((P.charging && P.mods.deflect) || (P.mods.pan > 0 && !P.panUsed)); if (guard) { if (!(P.charging && P.mods.deflect)) P.panUsed = true; E.emit('bullet:deflect', { b, pos }); const v = b.by; if (v?.alive && P.mods.returnFire) C.hit(v, { kind: 'bullet', power: 0.25, dirX: -b.dx, dirZ: -b.dz }); } else { P.hurt(b.dmg, { from: { x: b.ox, y: b.oy, z: b.oz }, by: b.by, kind: b.kind }); E.emit('bullet:hit', { b, pos, what }); } }
        else E.emit('bullet:hit', { b, pos, what, it });
      }
    } b.t += dt; if (b.t > 2.2) b.alive = false;
  }

  C.update = (dt) => {
    bumpCool = Math.max(0, bumpCool - dt); if (comboT > 0 && (comboT -= dt) <= 0) { if (combo > 1) E.emit('combo:end', { n: combo }); combo = C.combo = 0; }
    if (P.charging && P.chargeT > 0.12 && !toss && G.input.pressed('attack')) { clicks++; clickAt = G.real; }
    if (toss) { if (G.input.pressed('attack')) doToss(); else if (G.real - toss.t > TOSS_AFTER + 0.1) toss = null; } C.tossOpen = toss ? clamp(1 - (G.real - toss.t) / (TOSS_AFTER + 0.1)) : 0;
    // contacts
    if (P.alive && (!P.locked || P.locked.soft)) {
      const yaw = P.charging ? P.chargeYaw : P.yaw, fx = fwdX(yaw), fz = fwdZ(yaw); sw = Math.max(0, sw - dt); kk = Math.max(0, kk - dt);
      if (P.charging || sw > 0 || kk > 0 || P.speed > 8.5) for (const a of G.actors.slice()) {
        if (!a.alive || a.launchedAt || a.intangible) continue; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz), R = a.girth?.(P.pos) ?? a.radius ?? 0.4; if (d > 5) continue; if (a.pos.y - P.pos.y > 2.6) continue;
        const along = dx * fx + dz * fz, side = Math.abs(dx * -fz + dz * fx), ang = Math.abs(wrapPi(Math.atan2(-dx, -dz) - P.yaw));
        if (P.charging && along > -0.4 && along < 1.9 + R && side < (0.95 + R) * P.mods.reach) { const k = clamp(0.25 + 0.75 * P.chargePower) * clamp(P.speed / 13, 0.4 + 0.4 * P.chargePower, 1.1); strike(a, 'charge', k, fx, fz); }
        else if (P.charging && a.launchable && along > 0 && along < 1 + R && side < (0.95 + R) * P.mods.reach + 0.45) { const q = dx * -fz + dz * fx > 0 ? 0.6 : -0.6; strike(a, 'swipe', 0.2, fx * 0.8 - fz * q, fz * 0.8 + fx * q); } // the tip of an antler
        else if (sw > 0 && d < 2.5 + R && ang < 1.0) strike(a, 'swipe', 0.28, dx / d, dz / d);
        else if (kk > 0 && d < 2.7 + R && ang > 1.75) strike(a, 'kick', 0.62, dx / d, dz / d);
        else if (!P.charging && P.speed > 8.5 && a.launchable && along > 0 && along < 1.3 + R && side < 0.7 + R) { hitSet.clear(); strike(a, 'trample', 0.22, fx, fz); P.vel.multiplyScalar(0.8); }
      }
      if (P.charging) for (const it of G.colliders.query(P.pos.x + fx, P.pos.z + fz, 0.9)) if (it.soft && it.kind === 'tree' && it.ref) { G.veg.topple(it.ref, fx, fz, 1); E.emit('tree:smash', { tree: it.ref }); }
    }
    // flights
    for (const r of launches) { if (r.done) continue; r.t += dt; const b = r.body.com; r.maxH = Math.max(r.maxH, b.y - r.y); r.dist = Math.hypot(b.x - r.x, b.z - r.z);
      if (r.body.speed > 4.5) for (const a of G.actors.slice()) { if (a === r.actor || !a.alive || a.launchedAt || !a.launchable || r.met?.has(a)) continue; if (Math.abs(b.y - (a.pos.y + 0.9)) < 1.15 && dist2(b.x, b.z, a.pos.x, a.pos.z) < 0.95) { const v = Math.max(0.1, r.body.speed / 20), l = Math.hypot(r.body.vel.x, r.body.vel.z) || 1; (r.met ??= new Set()).add(a); const n = C.hit(a, { kind: 'body', power: v * P.mods.bowl, dirX: r.body.vel.x / l, dirZ: r.body.vel.z / l, by: r.by }); if (n && !n.absorb) { r.bowled++; E.emit('bowling', { rec: r, target: a, hit: n }); } { const slow = r.actor.kind === 'bull' ? 0.12 : 0.45; r.body.push(-r.body.vel.x * slow, 0, -r.body.vel.z * slow); } } }
      if (r.body.settled || r.t > 9) { r.done = true; r.landing ??= 'ground'; r.dist = Math.max(r.dist, r.flight || 0); r.total = (r.sum || 0) + r.dist; r.dist = Math.max(r.dist, r.best || 0); E.emit('launch:end', r); } }
    for (let i = launches.length - 1; i >= 0; i--) if (launches[i].done && launches[i].t > 0 && G.real - launches[i].real > 20) launches.splice(i, 1);
    for (const b of bullets) if (b.alive) stepBullet(b, dt); for (let i = bullets.length - 1; i >= 0; i--) if (!bullets[i].alive) bullets.splice(i, 1);
  };
  C.reset = () => { bullets.length = 0; launches.length = 0; combo = comboT = C.combo = 0; toss = null; };
  return C;
}
