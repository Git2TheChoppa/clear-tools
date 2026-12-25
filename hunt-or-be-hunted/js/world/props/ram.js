// What happens when a moose arrives. Light things tumble as physics boxes, tents fold up, toilets topple with dignity, trucks complain.
import * as THREE from 'three';
import { Batch, solo } from './batch.js';
import { shape } from './site.js';
import { Cage, rack, dent } from './cloth.js';
import { clamp, smooth } from '../../core/math.js';

const V = THREE.Vector3, Q = THREE.Quaternion, X = new V(), Y = new V(), Z = new V(), v = new V(), w = new V(), q = new Q(), q2 = new Q(), M = new THREE.Matrix4(),
  UP = new V(0, 1, 0), AX = new V(1, 0, 0), AZ = new V(0, 0, 1);
const CHIP = { wood: [0.42, 0.3, 0.18], metal: [0.45, 0.46, 0.47], cloth: [0.5, 0.45, 0.36], plastic: [0.6, 0.6, 0.58], straw: [0.62, 0.48, 0.22],
  stone: [0.4, 0.39, 0.37], ember: [0.05, 0.045, 0.04] };
/** Small things that burst out of bigger things: how many of each exist at once (scaled by tier). */
const BITS = [['can', { c: [0.4, 0.03, 0.025] }, 14], ['can', { c: [0.03, 0.12, 0.3] }, 10], ['ice', {}, 34], ['sausage', {}, 12], ['splinter', {}, 34],
  ['splinter', { c: [0.3, 0.27, 0.22] }, 30], ['roll', {}, 5], ['sock', {}, 6], ['coal', {}, 16]];

export function createRam(W) {
  const G = W.G, R = G.rng, E = G.events, loose = [], fallen = [], movers = [], given = new Set(), near = []; let run = null; const P = () => G.player;
  const drop = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }, first = (l, x) => { if (!l.includes(x)) l.push(x); };

  // ---------- shared bits ----------
  /** Push a thing's pose to wherever it is drawn, and take along what is bolted to it. */
  function sync(t) {
    if (t.solo) t.solo.sync(); else t.site?.batch.move(t.h);
    for (const k of t.kids) if (k.bolt && !k.off) {
      k.h.pos.copy(k.bolt.pos).applyQuaternion(t.h.quat).add(t.h.pos); k.h.quat.copy(t.h.quat).multiply(k.bolt.quat);
      if (k.turn) k.h.quat.multiply(q2.setFromAxisAngle(UP, k.turn)); sync(k);
    }
  }
  function vanish(t) {
    t.gone = true; if (t.solo) t.solo.group.visible = false; else t.site?.batch.show(t.h, false); if (t.body) G.physics.remove(t.body); drop(loose, t); drop(fallen, t);
    W.glow.off(t); ground(t, false);
  }
  /** Swap the shared instance for a private copy that may be bent. */
  function own(t, s) {
    if (t.solo) { if (!s) return t.solo; t.solo.dispose(); } t.solo = solo(G, s ? Object.create(t.h, { p: { value: shape(s) } }) : t.h); t.site?.batch.show(t.h, false);
    G.scene.add(t.solo.group); return t.solo;
  }
  /** The dark place under a thing goes when it does, and comes back where it comes to rest. */
  const ground = (t, on) => t.site?.batch.contact.lay(t.h, on, t.half, t.mid);
  /** What there is to gain from breaking it, once. Nothing for you if it was somebody else. */
  let who = null;
  function award(t, over) {
    if (t.smashed && !over) return null; t.smashed = true; if (who) return void E.emit('prop:smash', { name: t.name, xp: 0, kind: t.kind, x: t.pos.x, y: t.pos.y + 0.5, z: t.pos.z, ref: t, by: who }); if (G.run !== run) { run = G.run; given.clear(); } let loot = t.loot;
    if (loot && (G.progression?.loot?.includes(loot) || (given.has(loot) && !R.chance(0.12)))) loot = undefined; if (loot) given.add(loot);
    E.emit('prop:smash', { name: t.name, xp: t.xp, kind: t.kind, x: t.pos.x, y: t.pos.y + 0.5, z: t.pos.z, loot, ref: t, ...over }); return loot;
  }
  const chips = (t, n, y = 0.6, o = {}) => G.fx?.burst({ x: t.pos.x, y: t.pos.y + y, z: t.pos.z, n, kind: 'chip',
    color: t.chip || (t.fx === 'plastic' && t.color) || CHIP[t.fx] || CHIP.wood, size: 0.07, speed: 4.5, up: 1.2, gravity: -9.8, drag: 0.5, life: 0.9, spin: 5,
    jitter: 0.7, ground: true, ...o });
  const dust = (t, n, o = {}) => G.fx?.burst({ x: t.pos.x, y: t.pos.y + 0.25, z: t.pos.z, n, kind: 'puff', color: [0.4, 0.35, 0.28], alpha: 0.35, size: 0.7, grow: 1.3,
    speed: 1.6, up: 0.5, life: 1.1, jitter: t.r, ...o });
  /** Weight you can feel: a hitch, a shake, some lost speed. */
  function thud(e, mass) {
    if (e.by) return; const p = P(), k = clamp(mass / 120, 0.08, 1); G.hitstop?.(18 + 55 * k); p.addShake(0.25 + 0.6 * k, 0.18 + 0.2 * k); p.recoil?.(0.02 + 0.07 * k);
    p.vel.multiplyScalar(1 - 0.32 * k);
  }

  // ---------- debris ----------
  const bits = { batch: null, pools: [], live: [] };
  function makeBits() {
    const k = clamp(G.quality.particles, 0.35, 1), b = (bits.batch = new Batch(G));
    for (const [name, o, n] of BITS) {
      const pool = { name, i: 0, l: [] };
      for (let j = 0; j < Math.ceil(n * k); j++) pool.l.push({ h: b.add(shape([name, o]), { hidden: true, far: 45 }), v: new V(), s: new V(), rest: 0, life: 0 });
      bits.pools.push(pool);
    }
  }
  function spill(t, list) {
    for (const [name, n] of list) for (let i = 0; i < Math.ceil(n * clamp(G.quality.particles, 0.35, 1)); i++) {
      const pools = bits.pools.filter((p) => p.name === name); if (!pools.length || !bits.batch.built) return;
      const p = R.pick(pools), b = p.l[p.i++ % p.l.length], h = b.h, vx = t.kick?.x || 0, vz = t.kick?.z || 0;
      h.pos.set(t.pos.x + R.range(-0.25, 0.25), t.pos.y + (t.mid?.y || 0.4) + R.range(0, 0.35), t.pos.z + R.range(-0.25, 0.25));
      h.quat.setFromEuler(new THREE.Euler(R.range(0, 6), R.range(0, 6), 0));
      b.v.set(vx * R.range(0.3, 0.9) + R.range(-2.4, 2.4), R.range(2, 5.5), vz * R.range(0.3, 0.9) + R.range(-2.4, 2.4));
      b.s.set(R.range(-12, 12), R.range(-12, 12), R.range(-12, 12)); b.rest = 0; b.wet = false; if (!b.on) { b.on = true; bits.live.push(b); } bits.batch.show(h, true);
      bits.batch.move(h);
    }
  }
  function moveBits(dt) {
    const T = G.terrain, B = bits.live;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i], h = b.h; b.v.y -= 9.8 * dt; h.pos.addScaledVector(b.v, dt); const s = b.s.length();
      if (s > 0.01) h.quat.premultiply(q.setFromAxisAngle(v.copy(b.s).divideScalar(s), s * dt));
      const wl = T.waterHeightAt(h.pos.x, h.pos.z), g = Math.max(T.heightAt(h.pos.x, h.pos.z), wl > -1e8 ? wl - 0.02 : -1e9) + 0.015;
      if (h.pos.y < g) { h.pos.y = g; b.v.y = Math.abs(b.v.y) * 0.32; b.v.x *= 0.62; b.v.z *= 0.62; b.s.multiplyScalar(0.55); if (b.v.length() < 0.7) b.rest += dt; }
      bits.batch.move(h); if (b.rest > 0.12) { b.on = false; B[i] = B[B.length - 1]; B.pop(); }
    }
  }

  // ---------- tumbling boxes ----------
  function body(t) {
    if (t.body) G.physics.remove(t.body); ground(t, false);
    const a = t.half, hx = Math.max(a.x * 0.94, 0.05), hy = Math.max(a.y * 0.94, 0.05), hz = Math.max(a.z * 0.94, 0.05),
      b = G.physics.box({ x: 0, y: -hy, z: 0, hx, hy, hz, mass: t.mass, friction: t.slick ?? 0.75, bounce: 0.22, buoy: t.how === 'float' ? 1.7 : 1.15, ref: t,
      onContact: (kind, sp, it) => touch(t, kind, sp, it) });
    for (let i = 0; i < b.n; i++) {
      const k = i * 3; v.set(b.p[k], b.p[k + 1], b.p[k + 2]).add(t.mid).applyQuaternion(t.h.quat).add(t.h.pos); b.p[k] = b.o[k] = v.x; b.p[k + 1] = b.o[k + 1] = v.y;
      b.p[k + 2] = b.o[k + 2] = v.z;
    }
    G.physics.add(b); return (t.body = b);
  }
  /** Read the box back into the thing's own origin. */
  function pose(t) {
    const b = t.body, p = b.p, g = (i, k) => p[i * 3 + k];
    for (let k = 0; k < 3; k++) {
      X.setComponent(k, g(1, k) + g(3, k) + g(5, k) + g(7, k) - g(0, k) - g(2, k) - g(4, k) - g(6, k));
      Z.setComponent(k, g(2, k) + g(3, k) + g(6, k) + g(7, k) - g(0, k) - g(1, k) - g(4, k) - g(5, k));
    }
    X.normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); t.h.quat.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    t.h.pos.copy(t.mid).applyQuaternion(t.h.quat).negate(); t.h.pos.x += b.com.x; t.h.pos.y += b.com.y; t.h.pos.z += b.com.z; sync(t);
  }
  /** A flying prop met something solid: dominoes. */
  function touch(t, kind, sp, it) {
    if (sp > 3.5 && G.time - (t.clack || -9) > 0.12) {
      t.clack = G.time;
      if (kind !== 'water') chips(t, 3, t.mid.y, { size: 0.05, speed: 2 });
      else G.fx?.splash(t.pos.x, Math.max(0, G.terrain.waterHeightAt(t.pos.x, t.pos.z)), t.pos.z, clamp(sp / 7, 0.3, 1.4));
    }
    const o = it?.ref?.thing;
    if (o && o !== t && sp > 4 && o.how === 'light' && t.body) {
      const b = t.body.vel, l = Math.hypot(b.x, b.z) || 1; knock(o, b.x / l, b.z / l, sp * 0.65, { by: 'prop' });
    }
  }
  function knock(t, nx, nz, force, e = {}) {
    if (t.gone || !t.on) return; t.site?.solid(t, false); t.off = true;
    const small = 1.15 / (1 + t.mass / 70), s = clamp(force * small, 0.8, 17), lift = e.nudge ? 0.7 : Math.min(8.5, s * R.range(0.34, 0.62) + 0.8),
      side = R.range(-0.16, 0.16) * s, spin = (e.nudge ? 0.35 : 1) * R.range(3, 9) / (0.6 + t.r * 0.75) * (R.chance(0.8) ? 1 : -1);
    t.kick = { x: nx * s, z: nz * s };
    const b = body(t); b.setVelocity(nx * s + nz * side, lift, nz * s - nx * side, nz * spin, R.range(-3, 3) * (e.nudge ? 0.3 : 1), -nx * spin); first(loose, t);
    drop(fallen, t); W.glow.off(t);
    const most = Math.round(8 + 12 * clamp(G.quality.particles)); if (loose.length > most) loose[0].body.settled = true;
    for (const k of t.kids) if (k.on && !k.gone && !k.off) knock(k, nx + R.range(-0.5, 0.5), nz + R.range(-0.5, 0.5), force * R.range(0.5, 1), { by: 'kid' });
  }
  function light(t, e) {
    const hard = !e.nudge && e.force > 4; let loot = null;
    if (hard && !t.smashed) {
      loot = award(t); if (t.spill) spill({ ...t, kick: { x: e.nx * e.force * 0.7, z: e.nz * e.force * 0.7 } }, t.spill); chips(t, t.fx === 'straw' ? 34 : 9, t.half.y);
      if (t.fx === 'ember') embers(t);
      if (t.fx === 'straw') G.fx?.burst({ x: t.pos.x, y: t.pos.y + 0.4, z: t.pos.z, n: 26, kind: 'needle', color: CHIP.straw, size: 0.12, speed: 3.5, up: 1.5,
        gravity: -2.5, life: 2, flutter: true, jitter: 0.8, ground: true });
    }
    if (hard) thud(e, t.mass);
    if (loot) {
      for (const k of t.kids) if (k.on && !k.off) knock(k, e.nx, e.nz, e.force * 0.7, { by: 'kid' }); t.site?.solid(t, false); vanish(t);
    } else knock(t, e.nx, e.nz, e.force, e);
    if (t.row) for (const o of t.row) if (o !== t && !o.off && o.on && R.chance(0.6)) {
      o.off = true; W.later(0.09, () => o.on && knock(o, e.nx, e.nz, e.force * 0.4, { by: 'prop' }));
    }
    return { gaveWay: true };
  }
  function embers(t) {
    G.fx?.burst({ x: t.pos.x, y: t.pos.y + 0.6, z: t.pos.z, n: 46, kind: 'spark', color: [6, 1.9, 0.35], size: 0.05, speed: 5.5, up: 1.6, gravity: -5, drag: 0.8,
      life: 1.5, lit: 0, jitter: 0.4, ground: true });
    G.fx?.burst({ x: t.pos.x, y: t.pos.y + 0.6, z: t.pos.z, n: 9, kind: 'smoke', color: [0.4, 0.4, 0.42], alpha: 0.4, size: 0.7, grow: 1.2, speed: 1, up: 1.4, life: 2.2,
      jitter: 0.4 });
  }

  /** A camp fire does not fly, it gets spread around. */
  function scatter(t, e) {
    award(t); t.off = true; thud(e, 35); if (t.fx === 'ember') embers(t); else chips(t, 8, 0.2); dust(t, 7);
    if (t.spill) spill({ ...t, kick: { x: e.nx * e.force * 0.5, z: e.nz * e.force * 0.5 } }, t.spill); t.site?.solid(t, false); W.glow.off(t);
    t.h.quat.setFromAxisAngle(UP, Math.atan2(-e.nx, -e.nz)); own(t, t.kicked).light(t.lamp ? 0.6 : 0); ground(t, true); W.later(25, () => t.off && t.solo?.light(0));
    for (const k of t.kids) if (k.on && !k.off) knock(k, e.nx, e.nz, e.force * 0.7, { by: 'kid' }); return { gaveWay: true };
  }

  // ---------- cloth, strings and poles ----------
  function cloth(t, e) {
    const loot = award(t); t.off = true; t.site?.solid(t, false);
    if (t.lamp) {
      G.fx?.burst({ x: t.pos.x, y: t.pos.y + 1.6, z: t.pos.z, n: 14, kind: 'spark', color: [5, 3, 1.2], size: 0.05, speed: 3, up: 0.6, gravity: -6, life: 0.7, lit: 0,
        jitter: 1.6 });
      t.dark = true;
    }
    W.glow.off(t); thud(e, t.mass * 0.8); dust(t, 6); if (loot && t.takes) { vanish(t); return { gaveWay: true }; }
    const s = own(t, loot && t.robbed); if (t.lamp) s.light(0);
    const p = P(), cage = new Cage(G, t, s, { x: e.at?.x ?? p.pos.x, z: e.at?.z ?? p.pos.z, nx: e.nx, nz: e.nz, force: e.force },
      { stiff: t.stiff || 0, seed: t.x, deck: t.info.deck });
    movers.push({ t, step: (dt) => cage.step(dt) });
    for (const k of t.kids) if (k.on && !k.off) knock(k, e.nx + R.range(-0.6, 0.6), e.nz + R.range(-0.6, 0.6), e.force * R.range(0.4, 0.8), { by: 'kid' });
    return { gaveWay: true };
  }

  // ---------- tall boxes that go over on one edge ----------
  /** Local push direction, snapped to the side it will fall on: [axis 0 = x | 2 = z, sign]. */
  const local = (t, nx, nz) => { const c = Math.cos(t.yaw), s = Math.sin(t.yaw); return [nx * c - nz * s, nx * s + nz * c]; };
  function topple(t, e) {
    if (t.state === 2) return e.force > 5 ? (thud(e, t.mass), knock(t, e.nx, e.nz, e.force * 0.8, { by: 'prop' }), { gaveWay: true }) : { gaveWay: false };
    if (t.state === 1) return { gaveWay: true };
    const [lx, lz] = local(t, e.nx, e.nz), ax = !t.thin && Math.abs(lx) > Math.abs(lz) ? 0 : 2, sg = Math.sign(ax ? lz : lx) || 1,
      half = ax ? t.info.box?.[2] ?? t.half.z : t.info.box?.[0] ?? t.half.x, H = t.half.y * 2, lean = Math.atan2(half, t.half.y), g = 9.8 / (H * 0.62) * (t.slow ?? 0.75),
      over = Math.sqrt(2 * g * (1 - Math.cos(lean))), falls = e.force > (t.firm ?? 6.5);
    let a = 0, va = over * (falls ? 1.06 + 0.12 * clamp(e.power) : clamp(e.force / 6.5) * 0.8), hits = 0; t.state = 1; thud(e, t.mass); chips(t, 5, 1.1);
    if (falls) { t.off = true; t.site.solid(t, false); }
    const rest = t.rest.quat.clone(), base = t.rest.pos.clone(), pivot = new V(ax ? 0 : sg * half, 0, ax ? sg * half : 0), axis = ax ? AX : AZ,
      door = t.kids.find((k) => k.door);
    let vd = R.range(2, 4), done = false;
    movers.push({ t, step(dt) {
      va += g * Math.sin(a - lean) * dt; a += va * dt; if (a > 0.5) ground(t, false);
      if (a < 0) { a = 0; va = -va * 0.35; if (Math.abs(va) < 0.12) { a = 0; done = true; t.state = 0; } }
      if (a > Math.PI / 2) {
        a = Math.PI / 2; if (!hits++) land(t, sg, ax, H); va = -va * 0.2; if (hits > 3 || Math.abs(va) < 0.25) { done = true; t.state = 2; settle(t, sg, ax, H, half); }
      }
      q.setFromAxisAngle(axis, ax ? a * sg : -a * sg); t.h.quat.copy(rest).multiply(q); v.copy(pivot).sub(w.copy(pivot).applyQuaternion(q));
      t.h.pos.copy(v).applyQuaternion(rest).add(base); t.h.pos.y -= 0.35 * Math.min(t.half.x, 0.3) * smooth(1.2, 1.57, a);
      if (door) {
        const want = a > lean ? -2.1 : -0.25; vd += (want - (door.turn || 0)) * 34 * dt; vd *= Math.exp(-2.2 * dt);
        door.turn = clamp((door.turn || 0) + vd * dt, -2.5, 0.02);
      }
      sync(t); if (done) ground(t, true); return !done; } });
    return { gaveWay: falls };
  }
  function land(t, sg, ax, H) {
    award(t);
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), lx = ax ? 0 : sg, lz = ax ? sg : 0, dx = lx * c + lz * s, dz = -lx * s + lz * c, x = t.x + dx * H * 0.62,
      z = t.z + dz * H * 0.62, y = G.terrain.heightAt(x, z), d = Math.hypot(P().pos.x - x, P().pos.z - z);
    P().addShake(0.6 * clamp(1.4 - d / 14), 0.3); t.kick = { x: dx * 3, z: dz * 3 }; for (const k of t.kids) if (!k.door && k.on && !k.off) knock(k, dx, dz, 5, { by: 'kid' });
    G.fx?.burst({ x, y: y + 0.2, z, n: 16, kind: 'puff', color: [0.4, 0.35, 0.28], alpha: 0.35, size: 0.9, grow: 1.6, speed: 2.4, up: 0.5, life: 1.2, jitter: 1.4 });
    if (t.blue) {
      for (let i = 0; i < 3; i++)
        G.fx?.burst({ x: x + dx * i * 0.35, y: y + 0.45, z: z + dz * i * 0.35, n: 26, kind: 'drop', color: [0.03, 0.22, 0.75], size: 0.11, speed: 4.6, up: 1.35,
        gravity: -9.8, drag: 0.3, life: 1.1, jitter: 0.5 });
      G.fx?.burst({ x: x + dx * 0.5, y: y + 0.03, z: z + dz * 0.5, n: 7, kind: 'puff', color: [0.02, 0.13, 0.5], alpha: 0.55, size: 1.1, speed: 0.5, life: 7, flat: true,
        jitter: 0.9 });
    }
    if (t.spill) spill({ pos: { x, y, z }, mid: { y: 0.4 }, kick: t.kick }, t.spill); else chips(t, 14);
  }
  function settle(t, sg, ax, H, half) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), o = half + H / 2, lx = ax ? 0 : sg * o, lz = ax ? sg * o : 0, C = G.colliders;
    t.cols.push(C.addBox({ x: t.x + lx * c + lz * s, z: t.z - lx * s + lz * c, hx: ax ? half : H / 2, hz: ax ? H / 2 : half, rot: t.yaw, h: half * 2, y: t.y,
      kind: 'furniture', ref: t.ref }));
  }

  // ---------- a timber frame: leans further each time, then lies down ----------
  function frame(t, e) {
    if (e.force < 6 && !e.by) return { gaveWay: false }; if (t.state > 2) return { gaveWay: true }; t.state++; dust(t, 16, { size: 1.4 }); chips(t, 18, 1.6);
    spillAt(e, [['splinter', 7]]); const [lx] = local(t, e.nx, e.nz), last = t.state > 2, to = last ? 1.5 : 0.09 * t.state, s = own(t); ground(t, !last);
    let a = t.lean || 0, va = 0.5 * Math.sign(lx || 1) * (last ? 0 : 1), age = 0, boom = false;
    if (last) {
      award(t); t.off = true; t.site.solid(t, false); for (const k of t.kids) if (k.on && !k.off) knock(k, e.nx, e.nz, e.force * 0.4, { by: 'kid' }); const l = t.leaning;
      if (l) W.later(3.6, () => l.on && !l.off && t.off && knock(l, (t.x - l.x) / 5, (t.z - l.z) / 5, 1, { by: 'prop', nudge: true }));
    } // the ladder needs a moment to notice
    drop(movers, t.mover);
    t.mover = { t, step(dt) {
      age += dt;
      if (last) {
        va += (0.55 + 2.6 * Math.sin(Math.min(a, 1.5))) * dt; a += va * dt;
        if (a > to) {
          a = to;
          if (!boom) {
            boom = true; dust(t, 60, { size: 2.6, grow: 2.4, life: 2.4, alpha: 0.5, jitter: 7 }); chips(t, 50, 0.6, { jitter: 5 }); spillAt(e, [['splinter', 40]]);
            P().addShake(1.1 * clamp(1.6 - Math.hypot(P().pos.x - t.x, P().pos.z - t.z) / 30), 0.7);
          }
          va = -va * 0.08; if (Math.abs(va) < 0.12) { rack(s, a, t.eave); return false; }
        }
      } else { va += (to - a) * 26 * dt; va *= Math.exp(-2.4 * dt); a += va * dt; }
      t.lean = a; rack(s, a, t.eave); return last || age < 3;
    } };
    movers.push(t.mover); return { gaveWay: last };
  }
  const spillAt = (e, l) => {
    const p = P().pos; spill({ pos: { x: p.x + e.nx * 1.2, y: p.y, z: p.z + e.nz * 1.2 }, mid: { y: 1.2 }, kick: { x: e.nx * 3, z: e.nz * 3 } }, l);
  };

  // ---------- vehicles ----------
  function vehicle(t, e) {
    const [lx, lz] = local(t, e.nx, e.nz), box = t.info.box, big = !e.by && (e.power > 0.85 && e.force > 8), k = e.force / 13 / Math.max(0.6, t.mass / 1900);
    t.rock ??= { r: 0, p: 0, h: 0, vr: 0, vp: 0, vh: 0 }; const m = t.rock; m.vr += -lx * 1.5 * k; m.vp += lz * 0.75 * k; m.vh += 0.7 * k; t.alarm = t.alarm || 0;
    if (!e.by || e.force > 6) {
      const at = e.at || P().pos, c = Math.cos(t.yaw), s = Math.sin(t.yaw), dx = at.x - t.pos.x, dz = at.z - t.pos.z, px = clamp(dx * c - dz * s, -box[0], box[0]),
        pz = clamp(dx * s + dz * c, -box[2], box[2]), y = clamp(e.by ? 1.4 : 1.05, 0.5, box[1] * 1.7);
      dent(own(t), px, y, pz, lx, lz, (e.by ? 0.07 : 0.15) * clamp(k, 0.5, 1.3), e.by ? 0.5 : 0.85);
      if (t.info.mirrors) {
        let best = null, bd = 1.5;
        for (const c2 of t.kids) if (!c2.off && c2.on && c2.bolt) { const d = Math.hypot(c2.bolt.pos.x - px, c2.bolt.pos.z - pz); if (d < bd) { bd = d; best = c2; } }
        if (best) knock(best, -lx * c + e.nz, e.nx, 5, { by: 'kid' });
      }
      ground(t, true);
    }
    chips(t, 10, 1, { color: [0.5, 0.52, 0.53], x: P().pos.x + e.nx, z: P().pos.z + e.nz }); if (e.force > 5) alarm(t);
    if (!t.smashed) award(t, { name: t.name, xp: 12 }); if (!movers.some((o) => o.t === t)) movers.push({ t, step: (dt) => sway(t, dt) });
    if (!big) return { gaveWay: false }; thud(e, 90); if (!t.rolled) { t.rolled = true; award(t, { name: t.flip || 'Rearranged a truck', xp: 40 }); }
    t.site?.solid(t, false); const b = body(t), s = e.force * 0.3 * clamp(1700 / t.mass, 0.7, 1.3), roll = Math.abs(lx) > 0.72;
    b.setVelocity(e.nx * s, roll ? 2.1 : 0.9, e.nz * s, e.nz * (roll ? 2.5 : 0.7), roll ? R.range(-0.5, 0.5) : R.pick([-1.7, 1.7]), -e.nx * (roll ? 2.5 : 0.7));
    first(loose, t); for (const c of t.kids) if (!c.bolt && c.on && !c.off) knock(c, e.nx, e.nz, 6, { by: 'kid' }); return { gaveWay: true };
  }
  function sway(t, dt) {
    const m = t.rock, h = Math.min(dt, 0.05); if (t.body && !t.body.settled) return true;
    for (let i = 0; i < 2; i++) {
      const d = h / 2; m.vr += (-85 * m.r - 3.4 * m.vr) * d; m.r += m.vr * d; m.vp += (-110 * m.p - 4.5 * m.vp) * d; m.p += m.vp * d; m.vh += (-140 * m.h - 5 * m.vh) * d;
      m.h += m.vh * d;
    }
    if (t.body) return false; const px = -Math.sign(m.r) * t.info.box[0] * 0.82, pz = Math.sign(m.p) * t.info.box[2] * 0.66;
    q.setFromAxisAngle(AZ, m.r).multiply(q2.setFromAxisAngle(AX, m.p)); const o = t.base || t.rest; t.h.quat.copy(o.quat).multiply(q);
    v.set(px, 0, pz).sub(w.set(px, 0, pz).applyQuaternion(q)); v.y += Math.max(0, m.h) * 0.2; t.h.pos.copy(v).applyQuaternion(o.quat).add(o.pos);
    const still = Math.abs(m.r) + Math.abs(m.p) + Math.abs(m.h) < 0.002 && Math.abs(m.vr) + Math.abs(m.vp) + Math.abs(m.vh) < 0.02;
    if (still) { m.r = m.p = m.h = m.vr = m.vp = m.vh = 0; t.h.quat.copy(o.quat); t.h.pos.copy(o.pos); } sync(t); return !still;
  }
  const alarms = [];
  function alarm(t) { if (t.quiet || t.alarm > 0) return; t.alarm = 12; alarms.push(t); E.emit('car:alarm', { x: t.pos.x, z: t.pos.z, y: t.pos.y + 1, ref: t }); }
  function power(t, p) { t.h.power = p; if (t.solo) t.solo.light(p); else t.site?.batch.light(t.h, p); }
  function blink(dt) {
    for (let i = alarms.length - 1; i >= 0; i--) {
      const t = alarms[i]; t.alarm -= dt; const on = t.alarm > 0 && (t.alarm * 2.2) % 1 > 0.5; if (on !== t.lit) { t.lit = on; power(t, on ? 0.9 : 0); }
      if (t.alarm <= 0) alarms.splice(i, 1);
    }
  }

  // ---------- odds and ends ----------
  /** Hangs from its origin. The first good hit takes the tire off the rope and the rope home to nobody. */
  function swing(t, e) {
    t.sw ??= { a: 0, v: 0 };
    if (!t.smashed && e.force > 5) {
      const loot = award(t); thud(e, 13); if (loot) { t.off = true; t.site.solid(t, false); vanish(t); t = t.twin; t.site.batch.show(t.h, true); t.sw = { a: 0, v: 0 }; }
    }
    const o = t.sw; o.x = e.nx; o.z = e.nz; o.v += e.force * 0.34;
    if (!movers.some((m) => m.t === t)) movers.push({ t, step(dt) {
      o.v += (-4.3 * Math.sin(o.a) - 0.22 * o.v) * dt; o.a = clamp(o.a + o.v * dt, -2.2, 2.2);
      t.h.quat.setFromAxisAngle(v.set(-o.z, 0, o.x).normalize(), o.a).multiply(t.rest.quat); t.site.batch.move(t.h); return Math.abs(o.a) + Math.abs(o.v) > 0.01;
    } });
    return { gaveWay: true };
  }
  function fixed(t, e) {
    chips(t, 8, 1.2, { x: P().pos.x + e.nx, y: P().pos.y + 1.3, z: P().pos.z + e.nz }); if (e.force > 7) spillAt(e, [['splinter', 3]]); return { gaveWay: false };
  }
  function snap(t, e) {
    const loot = award(t); G.audio?.cue?.('trap', { x: t.pos.x, y: t.pos.y, z: t.pos.z }); P().addShake(0.45, 0.25); P().recoil?.(0.05);
    G.fx?.burst({ x: t.pos.x, y: t.pos.y + 0.2, z: t.pos.z, n: 10, kind: 'spark', color: [4, 3, 1.8], size: 0.05, speed: 3, up: 1.4, gravity: -8, life: 0.4, lit: 0 });
    if (loot) vanish(t); else knock(t, e.nx, e.nz, 5, { by: 'prop' }); return { gaveWay: true };
  }
  /** The tree under a stand was rammed hard, or somebody asked for it. Platform and ladder come down. */
  function fall(t, nx = 0, nz = 0) {
    if (t.state || !t.on) return false; t.state = 1; award(t); const s = nx || nz ? 1 : 0; if (!s) { nx = -Math.sin(t.yaw); nz = -Math.cos(t.yaw); }
    chips(t, 22, 0.2, { up: 0.4 }); dust(t, 8, { y: t.pos.y });
    W.later(0.16, () => {
      if (!t.on) return; knock(t, nx, nz, 3.4, { by: 'prop', nudge: true }); if (t.ladder?.on) knock(t.ladder, nx, nz, 2.6, { by: 'prop', nudge: true });
    });
    return true;
  }

  /** The platform rattles on its trunk. k about 0..1. */
  function shake(t, k = 1) {
    if (t.state || !t.on) return; const o = (t.sw ??= { a: 0, v: 0 }); o.v += (o.v < 0 ? -1.3 : 1.3) * k; chips(t, 4, 0, { size: 0.045, speed: 1.5 });
    if (movers.some((m) => m.t === t)) return;
    movers.push({ t, step(dt) {
      if (t.state) return false; o.v += (-190 * o.a - 5 * o.v) * Math.min(dt, 0.03); o.a += o.v * Math.min(dt, 0.03); const still = Math.abs(o.a) + Math.abs(o.v) < 0.004;
      t.h.quat.copy(t.rest.quat).multiply(q.setFromAxisAngle(AZ, still ? 0 : o.a)); sync(t); return !still;
    } });
  }

  const HOW = { light, gnome: light, float: light, fire: scatter, cloth, topple, frame, vehicle, swing, fixed, trap: snap };
  function hit(t, e) {
    if (!t.on || t.gone) return { gaveWay: true }; const f = HOW[t.how];
    if (t.off && t.how !== 'light' && t.how !== 'float' && t.how !== 'gnome' && t.how !== 'topple') return { gaveWay: true };
    who = e.by?.pos ? e.by : null;
    try { return f ? f(t, e) : { gaveWay: false }; } catch (err) { console.error('[props] ram', t.name, err); return { gaveWay: true }; } finally { who = null; }
  }
  /** Let go of everything a thing holds: its body, its private mesh, its place in every list. */
  function forget(t) {
    if (t.body) { G.physics.remove(t.body); t.body = null; } for (const l of [loose, fallen, alarms]) drop(l, t);
    for (let i = movers.length - 1; i >= 0; i--) if (movers[i].t === t) movers.splice(i, 1); if (t.solo) { t.solo.dispose(); t.solo = null; }
  }
  /** Undo everything for the next season. */
  function reset(t) {
    forget(t);
    t.h.pos.copy(t.rest.pos); t.h.quat.copy(t.rest.quat); t.off = t.smashed = t.gone = t.dark = t.rolled = t.lit = false; t.sw = null; t.state = 0; t.lean = 0;
    t.alarm = 0; t.rock = t.base = null; t.how = t.how0; t.yaw = t.yaw0; t.turn = t.door ? t.ajar || 0 : 0; t.site?.batch.move(t.h);
  }

  // ---------- every frame ----------
  /** Lawn furniture does not stop a walking moose. */
  function nudge(p) {
    if (!p.alive || p.speed < 0.9) return; near.length = 0; G.colliders.query(p.pos.x, p.pos.z, p.radius + 0.22, near);
    const nx = p.vel.x / (p.speed || 1), nz = p.vel.z / (p.speed || 1);
    for (const it of near) {
      const t = it.ref?.thing; if (!t || t.off || !t.on) continue; if (p.pos.y > it.y + it.h - 0.05) continue;
      if (t.how === 'trap') { hit(t, { force: 5, nx, nz, power: 0.2 }); continue; }
      if (t.how !== 'light' && t.how !== 'gnome' && t.how !== 'float' && t.how !== 'cloth' && t.how !== 'fire') continue;
      const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z; if (dx * nx + dz * nz < -t.r * 0.5) continue;
      if (t.how === 'cloth' || t.how === 'fire') { if (p.speed > 3.4) hit(t, { force: Math.max(5, p.speed), nx, nz, power: 0.3 }); continue; }
      hit(t, { force: p.speed, nx, nz, power: 0.3, nudge: p.speed < 4 });
    }
    for (let i = fallen.length - 1; i >= 0; i--) {
      const t = fallen[i], b = t.body, dx = b.com.x - p.pos.x, dz = b.com.z - p.pos.z, r = 0.8 + Math.min(1.1, (t.half.x + t.half.z) * 0.5);
      if (dx * dx + dz * dz > r * r || dx * nx + dz * nz < 0 || Math.abs(b.com.y - p.pos.y) > 2 || t.how === 'vehicle') continue; const l = Math.hypot(dx, dz) || 1;
      if (p.speed > 5 && !t.smashed) hit(t, { force: p.speed, nx, nz, power: 0.4 });
      else knock(t, dx / l * 0.5 + nx * 0.5, dz / l * 0.5 + nz * 0.5, p.speed * 0.8, { by: 'prop', nudge: p.speed < 6 });
    }
  }
  function update(dt) {
    if (bits.batch?.built) bits.batch.lod(G.camera.position); if (dt <= 0) return; const p = P(); if (p) nudge(p); blink(dt); if (bits.live.length) moveBits(dt);
    for (let i = loose.length - 1; i >= 0; i--) {
      const t = loose[i]; pose(t); if (!t.body.settled) continue; loose.splice(i, 1); G.physics.remove(t.body); fallen.push(t); if (t.how === 'vehicle') parkAgain(t);
      ground(t, true);
    }
    for (let i = movers.length - 1; i >= 0; i--) { const m = movers[i]; if (!m.step(dt)) { const j = movers.indexOf(m); if (j >= 0) movers.splice(j, 1); } }
  }
  /** A shoved truck is still a truck, just somewhere else, possibly on its side. */
  function parkAgain(t) {
    drop(fallen, t); const f = v.set(0, 0, -1).applyQuaternion(t.h.quat), u = w.set(0, 1, 0).applyQuaternion(t.h.quat); t.yaw = Math.atan2(-f.x, -f.z);
    const side = Math.abs(u.y) < 0.55, b = t.info.box, keep = t.solids, c = t.body.com;
    t.solids = [{ hx: side ? b[1] : b[0], hz: b[2], h: side ? b[0] * 2 : b[1] * 2, x: 0, z: 0, y: 0 }]; const o = t.h.pos.clone();
    t.h.pos.set(c.x, c.y - (side ? b[0] : b[1]), c.z); t.site?.solid(t, true); t.h.pos.copy(o); t.solids = keep; t.how = side ? 'fixed' : 'vehicle'; t.body = null;
    t.off = false; t.base = { pos: t.h.pos.clone(), quat: t.h.quat.clone() };
  }

  // launched hunters count as ammunition
  E.on('body:contact', ({ rec, speed, it, x, z }) => {
    const t = it?.ref?.thing; if (!t || speed < 4 || t.how === 'fixed' || t.how === 'stand') return; const b = rec.body.vel, l = Math.hypot(b.x, b.z) || 1;
    hit(t, { force: Math.min(speed, 12), nx: b.x / l, nz: b.z / l, power: 0.5, by: 'body', at: { x, z } });
  });
  // a swipe or a kick reaches the furniture too
  const sweep = (dir, force) => {
    const p = P(), x = p.pos.x + p.fwd.x * dir * 1.9, z = p.pos.z + p.fwd.z * dir * 1.9, done = new Set(); near.length = 0;
    for (const it of G.colliders.query(x, z, 1.15, [])) {
      const t = it.ref?.thing;
      if (t && t.on && !done.has(t)) {
        done.add(t); if (t.how === 'fixed' || t.how === 'stand' || t.how === 'frame') continue; hit(t, { force, nx: p.fwd.x * dir, nz: p.fwd.z * dir, power: 0.45 });
      }
    }
    for (const t of fallen.slice()) if (t.how !== 'vehicle' && Math.hypot(t.body.com.x - x, t.body.com.z - z) < 1.5) {
      if (!t.smashed) hit(t, { force, nx: p.fwd.x * dir, nz: p.fwd.z * dir, power: 0.45 }); else knock(t, p.fwd.x * dir, p.fwd.z * dir, force, { by: 'prop' });
    }
  };
  E.on('player:swipe', () => W.later(0.09, () => sweep(1, 8.5))); E.on('player:kick', () => W.later(0.08, () => sweep(-1, 9.5)));
  return { hit, reset, forget, update, fall, shake, sync, power, makeBits, bits };
}
