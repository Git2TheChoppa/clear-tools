// Puts one person together, once per drawn frame: what they are doing, then breathing, looking, walking, injuries, then hands and feet.
// Whenever the driver of a body part changes, a Fade (blend.js) hides the seam.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../../core/math.js';
import { BONE as B, CAST_ARM } from './rig.js';
import { Pose, Channels, Goal, TRUNK, DROOP, handQuat } from './pose.js';
import { Feet } from './gait.js';
import { Fade, FadeNumbers } from './blend.js';
import { ACTIONS, sit } from './actions.js';
import { aimGun, carryGun, fistItem, frontHand, frontItem, gunHand, gunInHand, holds, inFront, spotHand } from './carry.js';
import { Blink, express, speak } from './face.js';
import { SPOTS } from './spots.js';

const V = THREE.Vector3, Q = THREE.Quaternion, SIDES = ['L', 'R'], { sin, abs, exp, floor, max, PI } = Math;
const v1 = new V(), v2 = new V(), v3 = new V(), q1 = new Q(), q2 = new Q(), UP = new V(0, 1, 0), hash = (n) => { const v = sin(n * 91.7 + 4.1) * 43758.5453; return v - floor(v); };
/** Seconds to get from whatever was going on into an action. */
const HAND_OVER = { aim: 0.33, shoot: 0.03, reload: 0.26, freeze: 0.13, panic: 0.15, dive: 0.07, trip: 0.1, cower: 0.2, getup: 0.2, run: 0.25, sit: 0.55, nap: 0.7, kneel: 0.42, prone: 0.6, climb: 0.22, wave: 0.2 };
const NUMBERS = 'shL shR prL prR thL ixL fgL thR ixR fgR splay jaw wide smile sneer pout puff brow worry lidU lidD wink eyeY eyeP'.split(' ');
const hand = () => ({ base: '', a: null, b: null, k: 0, blend: false });

export class Animator {
  /** L: who (outfit.js). seed 0..1. */
  constructor(P, L, seed) {
    this.P = P; this.L = L; this.c = new Channels(); this.feet = new Feet(P, seed); this.blink = new Blink(seed); this.numbers = new FadeNumbers(NUMBERS);
    /** How the body is used right now; every solve starts from scratch. */
    this.h = { L: hand(), R: hand(), gun: null, item: null, at: { x: 0, y: 0, z: 0, turn: 0 }, legs: 'feet', gait: '', lie: 0, own: false, stiff: 0, slide: 0, bolt: 0, kick: 0, swayY: 0, swayP: 0, crutch: false, stiffL: false, hatDown: 0, cut: 0 };
    /** What actions can read. */
    this.x = { c: this.c, h: this.h, spare: new Channels(), t: 0, clock: seed * 40, mood: 0, seed, gun: null, sit: null, settling: 1, v: 0, side: 1, backward: false, aimYaw: 0, aimPitch: 0, fat: L.belly, fem: L.fem, pack: L.pack, tree: null, thrown: 9, horn: L.who === 'caller', hat: true, from: 'feet', lounge: 0, dusty: 9, item: null, lookY: null, lookP: null, phase: 0, rise: false };
    this.a = { x: 0, z: 0, yaw: 0, cos: 1, sin: 0, scale: 1, vx: 0, vz: 0, terrain: null, groundY: 0, snap: true, still: 0, heavy: smooth(0.4, 1, L.belly) };
    this.trunk = TRUNK.map(() => new Fade()); this.shown = { hp: new V(), lq: TRUNK.map(() => new Q()), L: { p: new V(), q: new Q(), pole: new V() }, R: { p: new V(), q: new Q(), pole: new V() }, gp: new V(), gq: new Q(), ip: new V(), iq: new Q() };
    this.hands = { L: { fade: new Fade(), a: null, b: null, base: '' }, R: { fade: new Fade(), a: null, b: null, base: '' } }; this.gunFade = new Fade(); this.itemFade = new Fade(); this.gunMode = ''; this.itemKind = null; this.cutN = 0;
    this.gp = new V(); this.gq = new Q(); this.ip = new V(); this.iq = new Q(); this.goal = new Goal(); this.cut = 0; this.fresh = true; this.gazeK = 0; this.gazeY = 0; this.gazeP = 0; this.pant = 0; this.talk = 0; this.loud = 0; this.bob = { belly: [0, 0], pack: [0, 0] }; this.weight = 1; this.nod = 0;
  }
  /** Forget everything that was going on: the next pose appears without a transition. */
  reset() { this.fresh = true; this.a.snap = true; this.bob.belly.fill(0); this.bob.pack.fill(0); }
  /** Start an action. */
  begin(name, secs = HAND_OVER[name] ?? 0.3) { this.act = name; this.cut = max(this.cut, secs); }

  /** arms: {gun, inj, item} what is on them. look = point in the person's space or null. far: 0 near .. 2 a few pixels. */
  solve(dt, { gun, gunOn, inj, look, far }) {
    const { P, c, h, x, a } = this, fresh = this.fresh; c.rest(); h.L.a = h.L.b = h.R.a = h.R.b = null; h.L.k = h.R.k = 0; h.L.blend = h.R.blend = false; h.L.base = h.R.base = ''; h.gun = h.item = null; h.at.x = h.at.y = h.at.z = h.at.turn = 0; h.legs = 'feet'; h.gait = ''; h.lie = h.stiff = h.slide = h.bolt = h.kick = h.swayY = h.swayP = h.hatDown = h.cut = 0; h.own = h.crutch = h.stiffL = false;
    x.gun = gunOn ? gun : null; x.v = Math.hypot(a.vx, a.vz); x.phase = this.feet.phase; this.aimAt(look);
    (ACTIONS[this.act] || ACTIONS.idle)(x); if (x.sit) sit(x); if (x.gun && !h.gun) h.gun = 'ready'; if (!x.gun) h.gun = null;
    if (this.forced !== undefined && this.forced !== h.item) { h.item = this.forced; if (h.item && !inFront(h.item)) { h.R.a = h.item === 'phone' ? SPOTS.screen : /selfie|rod|mallow|spatula/.test(h.item) ? null : SPOTS.hold; h.R.b = null; h.R.k = 0; c.thR = 0.75; c.ixR = c.fgR = 0.85; } if (x.gun && h.item) h.gun = 'sling'; }
    if (inj.fullcast || inj.armcast) this.cast(inj); let cut = this.cut; this.cut = 0; if (h.cut !== this.cutN) { this.cutN = h.cut; cut = max(cut, 0.2); }
    this.habits(dt, far); this.gaze(dt, inj);
    for (const s of SIDES) if (!h[s].base) h[s].base = x.gun && h.gun !== 'hand' && holds(h.gun, s) ? 'gun' : 'arm';
    if (inj.fullcast) h.stiffL = true; this.feet.update(dt, a, c, h); if (fresh) this.numbers.stop(); else if (cut) this.numbers.start(c, cut); this.numbers.step(dt); this.numbers.apply(c); this.alive(dt);
    // trunk
    P.trunk(c); if (h.lie > 0) this.slope(h.lie); const S = this.shown; for (let i = 0; i < TRUNK.length; i++) { const f = this.trunk[i], q = P.lq[i]; if (fresh) f.stop(); else if (cut) f.start(i ? v1.set(0, 0, 0) : S.hp, S.lq[i], i ? v1 : P.hp, q, cut); f.step(dt); if (i) f.turn(q); else f.apply(P.hp, q); S.lq[i].copy(q); } S.hp.copy(P.hp); P.settle();
    const sL = c.shL, sR = c.shR; P.shoulders(sL, sR, c.prL, c.prR);
    // gun, then things in front of the face, then hands, then things in hands
    const front = h.item && inFront(h.item); if (x.gun && h.gun !== 'hand') this.poseGun(dt, gun, cut); if (front) { frontItem(P, h.item, h.at, this.ip, this.iq); this.hold(this.itemFade, h.item !== this.itemKind || cut, S.ip, S.iq, this.ip, this.iq, cut || 0.25, dt, !this.itemKind || fresh); P.p[B.item].copy(this.ip); P.q[B.item].copy(this.iq); } this.itemKind = h.item;
    if (h.crutch || inj.crutch) this.crutch(dt); for (const s of SIDES) this.reach(dt, s, gun, front, cut, inj);
    for (const s of SIDES) { const d = P.hand[s].p.y - P.p[B['arm' + s]].y, k = DROOP * smooth(-0.45, 0.02, d) + 0.42 * smooth(-0.05, 0.42, d); if (s === 'L') c.shL = sL + k; else c.shR = sR + k; } P.shoulders(c.shL, c.shR, c.prL, c.prR);
    if (x.gun && h.gun === 'hand') { gunInHand(P, P.hand.R, this.gp, this.gq); this.hold(this.gunFade, this.gunMode !== 'hand', S.gp, S.gq, this.gp, this.gq, 0.15, dt, fresh); this.gunMode = 'hand'; P.p[B.gun].copy(this.gp); P.q[B.gun].copy(this.gq); } if (h.item && !front) { fistItem('R', h.item, P.hand.R, this.ip, this.iq); P.p[B.item].copy(this.ip); P.q[B.item].copy(this.iq); S.ip.copy(this.ip); S.iq.copy(this.iq); }
    this.feet.finish(dt, c, fresh ? 0 : cut); for (const s of SIDES) { P.arm(s, P.hand[s]); P.leg(s, P.foot[s]); } this.trimmings(dt, far, inj); this.fresh = false; a.snap = false;
  }
  /** Fade helper for a transform that is remembered between frames. */
  hold(f, changed, sp, sq, p, q, secs, dt, fresh) { if (fresh) f.stop(); else if (changed) f.start(sp, sq, p, q, secs); f.step(dt); f.apply(p, q); sp.copy(p); sq.copy(q); }

  // ---------- layers ----------
  /** Direction to what they are looking at, from where the head was last frame. */
  aimAt(look) { const x = this.x; if (!look) { x.lookY = x.lookP = null; return; } v1.copy(look).sub(this.fresh ? v2.set(0, 1.65, 0) : this.P.p[B.head]); x.lookY = Math.atan2(-v1.x, -v1.z); x.lookP = Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); }
  /** Build, age, breath and nerves. */
  habits(dt, far) {
    const { c, h, x, L } = this, k = x.sit || h.lie ? 0.4 : 1, old = L.age * k * (1 - 0.5 * x.fem); c.spP += 0.03 * old - 0.05 * x.fat * k; c.chP += 0.09 * old - 0.02 * x.fat * k; c.neP += 0.09 * old + 0.02 * k; c.hdP -= 0.13 * old - 0.03 * k; c.prL += 0.12 * old; c.prR += 0.12 * old; c.aLE += 0.1 * x.fat; c.aRE += 0.1 * x.fat;
    this.pant = damp(this.pant, x.v > 2.6 ? 1 : 0, x.v > 2.6 ? 0.5 : 0.22, dt); if (h.stiff || far > 1) return; const p = this.pant, m = x.mood, w = this.breath = (this.breath || x.seed * 6) + dt * (1.5 + 1.8 * m + 5.5 * p), b = sin(w); c.chP -= b * (0.009 + 0.008 * m + 0.022 * p); c.spP += b * 0.004; c.shL += (0.5 + 0.5 * b) * (0.02 + 0.05 * p + 0.03 * m); c.shR += (0.5 + 0.5 * b) * (0.02 + 0.05 * p + 0.03 * m); if (p > 0.2) c.jaw = max(c.jaw, p * (0.1 + 0.08 * b));
    if (m > 0.65 && !h.lie) { const t = x.clock, q = (m - 0.65) * 0.02; c.chR += q * sin(t * 43); c.hdR += q * sin(t * 37 + 1); c.hx += q * 0.12 * sin(t * 51); }
  }
  /** Eyes first, then the head, then a little of the chest. */
  gaze(dt, inj) {
    const { c, x } = this, has = x.lookY !== null; this.gazeK = damp(this.gazeK, has ? 1 : 0, 6, dt); const base = c.hYaw + c.spY + c.chY, tilt = c.hPitch + c.spP + c.chP; if (has) { let y = wrapPi(x.lookY - base); if (abs(y) > 2.1) y = Math.sign(this.gazeY || y) * 1.15; y = clamp(y, -1.55, 1.55); const p = clamp(-x.lookP - tilt, -0.95, 0.85); if (this.fresh) { this.gazeY = y; this.gazeP = p; } const e = clamp(y - this.gazeY, -0.55, 0.55); this.gazeY = damp(this.gazeY, y, 7.5, dt); this.gazeP = damp(this.gazeP, p, 7.5, dt); this.dartY = e; }
    const K = c.lookK * this.gazeK; if (K > 0.01) { const y = this.gazeY, p = this.gazeP; c.chY += 0.2 * y * K; c.spY += 0.08 * y * K; const n = clamp(y * 0.72, -1.05, 1.05); c.neY = lerp(c.neY, n * 0.42, K); c.hdY = lerp(c.hdY, n * 0.58, K); c.neP = lerp(c.neP, p * 0.38, K); c.hdP = lerp(c.hdP, p * 0.6, K); c.eyeY += clamp((this.dartY || 0) + (y - n - 0.28 * y) * 0.6, -0.6, 0.6) * K; c.eyeP += p * 0.12 * K; }
    // eyes never quite hold still
    const n = floor(x.clock * 1.35 + x.seed * 50), wide = has ? 0.05 : 0.22; c.eyeY += (hash(n) - 0.5) * wide; c.eyeP += (hash(n + 0.5) - 0.5) * wide * 0.5;
    if (inj.neckbrace || inj.halo) { const k = inj.halo ? 0.03 : 0.16, ly = (c.neY + c.hdY) * (1 - k), lp = (c.neP + c.hdP) * (1 - k); for (const n of NECK) c[n] *= k; c.chY += ly * 0.55; c.spY += ly * 0.35; c.chP += lp * 0.22; c.spP += lp * 0.12; c.hdP -= 0.1; }
  }
  /** Blinking and talking go on top of everything. */
  alive(dt) { const { c } = this; const b = this.blink.step(dt); if (!this.h.stiff) { c.lidU *= 1 - b; c.lidD *= 1 - 0.4 * b; } if (this.talk > 0) { this.talk -= dt; if (this.screaming) { express(c, 'scream', 0.85); c.jaw = 0.8 + 0.25 * sin(this.x.clock * 8); } else speak(c, this.x.clock, this.loud); this.nod = damp(this.nod, 1, 8, dt); } else this.nod = damp(this.nod, 0, 4, dt); if (this.nod > 0.01 && !this.h.lie) { c.hdP += 0.05 * this.nod * sin(this.x.clock * 6.3); c.hdR += 0.04 * this.nod * sin(this.x.clock * 3.1); } }
  /** Lying people follow the lie of the land. */
  slope(k) { const { P, a, feet } = this; if (!a.terrain) return; const f = feet.ground(a, 0, -0.6), b = feet.ground(a, 0, 0.6), l = feet.ground(a, -0.35, 0), r = feet.ground(a, 0.35, 0); v1.set(-(r - l) / 0.7, 1, -(b - f) / 1.2).normalize(); q1.setFromUnitVectors(UP, v1); q2.identity().slerp(q1, k); P.hp.applyQuaternion(q2); P.lq[0].premultiply(q2); }

  // ---------- hands ----------
  poseGun(dt, gun, cut) {
    const { P, h, x, gp, gq } = this, S = this.shown; if (h.gun === 'aim') aimGun(P, gun, x.aimYaw + h.swayY, x.aimPitch + h.swayP, 0, 0.05 * h.kick, 0.11 * h.kick, gp, gq); else { carryGun(P, h.gun, x, gp, gq); if (h.swayP || h.swayY) gq.multiply(Pose.euler(h.swayP, h.swayY, 0, q1)); }
    const changed = h.gun !== this.gunMode; this.hold(this.gunFade, changed, S.gp, S.gq, gp, gq, h.gun === 'aim' ? 0.34 : max(cut, 0.3), dt, this.fresh || !this.gunMode); this.gunMode = h.gun; P.p[B.gun].copy(gp); P.q[B.gun].copy(gq);
  }
  /** Where one hand wants to be, from its base (hanging arm, gun or two-handed thing) or a spot. */
  want(s, spot, gun, front, out) {
    const { P, c, h } = this; if (spot) return spotHand(P, s, spot, out); if (front && frontHand(P, s, h.item, this.ip, this.iq, out)) return out; if (h[s].base === 'gun') return gunHand(P, s, gun, this.gp, this.gq, h.gun, h.slide, out); if (s === 'R' && this.onCrutch) return this.crutchHand(out);
    return s === 'L' ? P.armGoal(s, c.aLE, c.aLA, c.aLT, c.aLB, c.aLR, c.aLP, c.aLD, out, c.aLS) : P.armGoal(s, c.aRE, c.aRA, c.aRT, c.aRB, c.aRR, c.aRP, c.aRD, out, c.aRS);
  }
  reach(dt, s, gun, front, cut, inj) {
    const { P, h, c } = this, u = h[s], g = P.hand[s], w = this.hands[s], S = this.shown[s]; let base = u.base + (front ? h.item : ''); if (s === 'L' && inj.fullcast) { const [E, A, T, bend] = CAST_ARM; P.armGoal(s, E, A, T, bend, 0.25, 0, 0, g); base = 'cast'; } else if (s === 'L' && inj.armcast) { this.slung(g); base = 'sling'; } else { this.want(s, u.a, gun, front, g); if (u.k > 0.001 && (u.b || u.blend)) { this.want(s, u.b, gun, front, this.goal); g.p.lerp(this.goal.p, u.k); g.q.slerp(this.goal.q, u.k); g.pole.lerp(this.goal.pole, u.k); } }
    const changed = u.a !== w.a || u.b !== w.b || base !== w.base; if (this.fresh) { w.fade.stop(); S.pole.copy(g.pole); } else if (cut || changed) w.fade.start(S.p, S.q, g.p, g.q, max(cut, changed ? 0.24 : 0)); w.a = u.a; w.b = u.b; w.base = base; w.fade.step(dt); w.fade.apply(g.p, g.q); S.pole.lerp(g.pole, this.fresh ? 1 : 1 - exp(-dt * 16)); g.pole.copy(S.pole); S.p.copy(g.p); S.q.copy(g.q);
    if (u.base === 'gun' && !u.a) { if (s === 'R') { c.thR = 0.72; c.ixR = h.gun === 'aim' ? 0.62 : 0.5; c.fgR = 1.15; } else { c.thL = 0.5; c.ixL = 0.78; c.fgL = 0.85; } } if (base === 'sling' || base === 'cast') { c.thL = 0.25; c.ixL = 0.35 + 0.1 * sin(this.x.clock * 2.3); c.fgL = 0.4 + 0.12 * sin(this.x.clock * 1.9); }
  }
  /** Things a plaster cast has an opinion about. */
  cast() { const { h, c } = this; h.L.a = h.L.b = null; h.L.k = 0; h.L.blend = false; h.L.base = 'arm'; if (h.legs === 'feet') { c.fLx += 0.03; } }
  /** Left forearm in a sling across the stomach. */
  slung(g) { const { P } = this, q = P.q[B.chest], f = P.fat; P.carry(B.chest, -0.03, 1.2, -0.225 - 0.124 * f, g.p); handQuat('L', v2.set(0.96, 0.14, -0.22), v3.set(0.2, 0.1, 0.97), g.q); g.q.premultiply(q); g.pole.set(-0.35, -0.8, 0.35).applyQuaternion(q); }
  /** One crutch under the right arm: planted while the bad leg carries, swung while the good one does. */
  crutch(dt) {
    const { P, h, x, feet } = this, go = feet.mode === 'go', u = feet.phase, f = go ? (u < 0.5 ? lerp(0.3, -0.26, u / 0.5) : lerp(-0.26, 0.3, smooth(0.5, 0.95, u))) : 0.06, lift = go && u > 0.5 ? 0.05 * sin((u - 0.5) * 2 * PI) : 0; const p = P.p[B.prop], q = P.q[B.prop]; if (h.lie || x.sit || h.legs === 'own') { p.set(0.62 + 0.1 * x.fat, 0.03, -0.1); Pose.euler(1.55, 0.25, 0, q); this.onCrutch = false; return; }
    Pose.euler(-f, 0, 0.06 + 0.05 * x.fat, q); const s = 0.955; p.set(0.27 + 0.09 * x.fat, 0, -0.05 + 0.03 * sin(u * 2 * PI) * (go ? 1 : 0)); p.y = s * Math.cos(f) + lift + feet.ground(this.a, p.x, p.z - s * sin(f)); this.onCrutch = !h.R.a && h.R.base === 'arm' && !h.item;
  }
  crutchHand(g) { const { P } = this, q = P.q[B.prop]; v2.set(0.12, -0.62, -0.78).normalize(); v3.set(-0.62, -0.72, 0.25); v3.addScaledVector(v2, -v3.dot(v2)).normalize(); g.p.set(0, 0.016, 0.012).addScaledVector(v2, -0.078).addScaledVector(v3, -0.026).applyQuaternion(q).add(P.p[B.prop]); handQuat('R', v2, v3, g.q); g.q.premultiply(q); g.pole.set(0.75, 0.1, 0.85); return g; }

  // ---------- the rest of the body ----------
  /** One axis of something loose on a spring: value and speed. */
  spring(s, target, w, z, dt) { const n = dt > 0.02 ? 2 : 1, d = dt / n; for (let i = 0; i < n; i++) { s[1] += (w * w * (target - s[0]) - 2 * z * w * s[1]) * d; s[0] += s[1] * d; } return s[0] - target; }
  trimmings(dt, far, inj) {
    const { P, c, h, x, bob } = this; const y = P.p[B.spine].y; if (this.fresh) { bob.belly[0] = bob.pack[0] = y; bob.belly[1] = bob.pack[1] = 0; }
    this.fingers(c, far); if (far < 2) P.face(c); else P.rigid(); P.hang(B.belly); P.p[B.belly].y += clamp(this.spring(bob.belly, y, 13, 0.16, dt), -0.07, 0.07) * x.fat * 0.75; P.hang(B.pack); const b = clamp(this.spring(bob.pack, y, 19, 0.3, dt), -0.04, 0.04) * 0.7; P.p[B.pack].addScaledVector(v1.set(0, 1, 0).applyQuaternion(P.q[B.chest]), b);
    this.hat(h, inj); P.hang(B.bolt); if (h.bolt) P.p[B.bolt].add(v1.set(0, 0, x.gun === 'crossbow' ? -0.2 * h.bolt : x.gun === 'shotgun' ? h.bolt : 0.075 * h.bolt).applyQuaternion(P.q[B.gun]));
  }
  fingers(c, far) { if (far > 1) return; this.P.fingers('L', c.thL, c.ixL, c.fgL, c.splay); this.P.fingers('R', c.thR, c.ixR, c.fgR, c.splay); }
  hat(h, inj) { const { P, L } = this, back = L.hat === 'backcap'; P.hang(B.hat, back ? Pose.euler(0.14, 0, 0, q1).multiply(q2.setFromAxisAngle(UP, PI)) : h.hatDown ? Pose.euler(0.42 * h.hatDown, 0, 0, q1) : null); if (back) P.p[B.hat].add(v1.set(0, 0, 0.018).applyQuaternion(P.q[B.head])); if (h.hatDown) P.p[B.hat].add(v1.set(0, 0.004, -0.03).applyQuaternion(P.q[B.head])); if (inj.bandage) { P.p[B.hat].add(v1.set(0, 0.03, 0.004).applyQuaternion(P.q[B.head])); P.s[B.hat] = 1.05; } else P.s[B.hat] = 1; }
  /** Falling: the body says where everything is, this only adds what hangs off it. */
  loose(gun, item, far, inj) { const { P, c } = this; for (const s of SIDES) { const S = this.shown[s]; S.p.copy(P.hand[s].p); S.q.copy(P.hand[s].q); S.pole.copy(P.hand[s].pole); const f = this.feet.last[s]; f.p.copy(P.foot[s].p); f.q.copy(P.foot[s].q); P.arm(s, P.hand[s]); P.leg(s, P.foot[s]); } this.shown.hp.copy(P.hp); P.lq.forEach((q, i) => this.shown.lq[i].copy(q)); this.numbers.apply(c); this.fingers(c, far); if (far < 2) P.face(c); else P.rigid(); P.hang(B.belly); P.hang(B.pack); this.hat(NOTHING, inj); P.hand.R.p.copy(P.p[B.handR]); if (gun) { gunInHand(P, P.hand.R, P.p[B.gun], P.q[B.gun]); P.hang(B.bolt); } if (item && !gun) fistItem('R', item, P.hand.R, P.p[B.item], P.q[B.item]); }
  /** The person's origin moved (world transform from -> to) while the body did not: re-express what was last shown. */
  rebase(from, to, scale) {
    q1.setFromAxisAngle(UP, to.yaw - from.yaw).invert(); const move = (p) => { p.multiplyScalar(scale).applyAxisAngle(UP, from.yaw); p.x += from.x - to.x; p.y += from.y - to.y; p.z += from.z - to.z; p.applyAxisAngle(UP, -to.yaw).divideScalar(scale); }; const S = this.shown; move(S.hp); S.lq[0].premultiply(q1); for (const s of SIDES) { move(S[s].p); S[s].q.premultiply(q1); S[s].pole.applyQuaternion(q1); const f = this.feet.last[s]; move(f.p); f.q.premultiply(q1); } move(S.gp); S.gq.premultiply(q1); move(S.ip); S.iq.premultiply(q1);
  }
}
const NECK = ['neP', 'neY', 'neR', 'hdP', 'hdY', 'hdR'], NOTHING = { hatDown: 0 };
