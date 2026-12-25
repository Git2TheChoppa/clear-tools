// Reads a person out of the fifteen points of a physics body: trunk and shoulder girdle from the points, elbows and knees bent the way they
// bend, hands and feet trailing behind. While they are in the air some life is added on top: arms look for something to hold, legs keep running.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../core/math.js';
import { BONE as B } from './rig.js';
import { Pose, handQuat } from './pose.js';
import { express, hump } from './face.js';

const V = THREE.Vector3, Q = THREE.Quaternion, { sin, cos, max, min, PI } = Math;
/** Physics points, in the order physics.js wants them, and the bone (and rest offset) each one sits on. */
export const JOINTS = [['head', 0, 1.65, -0.005], ['chest', 0, 1.34, 0], ['hips', 0, 0.98, 0], ['armL'], ['armR'], ['foreL'], ['foreR'], ['handL'], ['handR'], ['thighL'], ['thighR'], ['shinL'], ['shinR'], ['footL'], ['footR']].map(([n, x, y, z]) => ({ i: B[n], at: x === undefined ? null : [x, y, z] }));
const HEAD = 0, CHEST = 1, HIPS = 2, S = { L: { sho: 3, elb: 5, hand: 7, hip: 9, knee: 11, foot: 13, k: -1 }, R: { sho: 4, elb: 6, hand: 8, hip: 10, knee: 12, foot: 14, k: 1 } };
const x1 = new V(), y1 = new V(), z1 = new V(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), m1 = new THREE.Matrix4(), qh = new Q(), qc = new Q(), qs = new Q(), q1 = new Q(), q2 = new Q(), REST_HEAD = new V(0, 0.155, -0.032).normalize(), XA = new V(1, 0, 0);
/** Rotation with +X along right and +Y as near as possible to up. */
function frame(right, up, out) { x1.copy(right).normalize(); y1.copy(up).addScaledVector(x1, -up.dot(x1)); if (y1.lengthSq() < 1e-8) y1.set(0, 1, 0); y1.normalize(); z1.crossVectors(x1, y1); return out.setFromRotationMatrix(m1.makeBasis(x1, y1, z1)); }
const FLAIL = { E: 0, A: 0, B: 0 };

export class Rag {
  constructor(body, seed) {
    this.body = body; this.t = 0; this.pt = Array.from({ length: 15 }, () => new V()); this.last = new V(body.com.x, body.com.y, body.com.z); this.vel = new V(body.vel.x, body.vel.y, body.vel.z); this.speed = this.vel.length(); this.air = 1; this.life = 1; this.hurt = 0; this.rest = 0; this.landed = false; this.seed = seed; this.beat = 6 + seed * 4;
    this.pole = { L: new V(0, 0, 0), R: new V(0, 0, 0) }; this.trail = { L: new V(), R: new V() }; this.goal = { p: new V(), q: new Q(), pole: new V() };
  }
  /** Something was hit. */
  bump(speed) { this.landed = true; this.hurt = Math.min(1.2, max(this.hurt, speed / 7)); }
  /** Speeds are measured from the points themselves, because a replay moves them by hand. */
  sense(dt, G) {
    const b = this.body, c = b.com; this.t += dt; if (dt > 1e-4) { v1.set(c.x, c.y, c.z).sub(this.last).divideScalar(dt); if (v1.length() < 80) this.vel.lerp(v1, 1 - Math.exp(-dt * 30)); this.last.set(c.x, c.y, c.z); this.speed = this.vel.length(); }
    let low = 1e9; for (let i = 0; i < 15; i++) low = min(low, b.p[i * 3 + 1] - G.terrain.heightAt(b.p[i * 3], b.p[i * 3 + 2])); const up = low > 0.2 && this.speed > 1.2 && !b.stuck; this.air = damp(this.air, up ? 1 : 0, up ? 5 : 14, dt); if (!up && this.t > 0.25 && !this.landed && low < 0.16) this.bump(this.speed);
    this.wet = b.inWater > 0.05 || G.terrain.waterHeightAt(c.x, c.z) > c.y - 0.05; this.hurt = max(0, this.hurt - dt * 1.1); this.rest = this.speed < 0.45 && !up ? this.rest + dt : 0;
    this.life = damp(this.life, b.stuck ? 0.42 : this.wet ? 0.6 : up ? (this.landed ? 0.35 : 0.72) : 0, up ? 7 : 5, dt);
  }
  /** Fill the pose. org = world position of the person's origin, c = channels for the face and fingers, look = a point to stare at or null (both in the person's space). */
  solve(dt, P, c, org, scale, look, still) {
    const p = this.body.p, q = this.pt, t = this.t, k = 1 / scale; for (let i = 0; i < 15; i++) q[i].set((p[i * 3] - org.x) * k, (p[i * 3 + 1] - org.y) * k, (p[i * 3 + 2] - org.z) * k);
    // trunk
    const mid = v1.copy(q[3]).add(q[4]).multiplyScalar(0.5); frame(v2.copy(q[10]).sub(q[9]), v3.copy(q[CHEST]).sub(q[HIPS]), qh); frame(v2.copy(q[4]).sub(q[3]), v3.copy(mid).sub(q[HIPS]), qc);
    // thighs in front curl the back, legs behind arch it
    v2.copy(q[11]).add(q[12]).multiplyScalar(0.5).sub(q[HIPS]).applyQuaternion(q1.copy(qh).invert()); const curl = clamp(Math.atan2(-v2.z, -v2.y) * 0.3, -0.32, 0.45) - 0.14 * this.life; qh.multiply(q1.setFromAxisAngle(XA, curl * 0.45)); qc.multiply(q1.setFromAxisAngle(XA, curl * -0.5));
    P.hp.set(0, 0, 0.01).applyQuaternion(qh).add(q[HIPS]); P.lq[0].copy(qh); qs.copy(qh).slerp(qc, 0.5); P.lq[1].copy(qh).invert().multiply(qs); P.lq[2].copy(qs).invert().multiply(qc); P.settle();
    // neck: follows the head point, then the face turns to what did this
    v2.copy(q[HEAD]).sub(P.p[B.neck]).applyQuaternion(q1.copy(qc).invert()).normalize(); q1.setFromUnitVectors(REST_HEAD, v2); const n = q2.identity().slerp(q1, 0.55); P.lq[3].copy(n); P.lq[4].copy(n);
    if (look) { // as far as a neck goes; not at all when it is behind him
      v2.copy(look).sub(P.p[B.neck]).applyQuaternion(q1.copy(qc).invert()).normalize(); const yaw = Math.atan2(-v2.x, -v2.z), a = this.air * smooth(2.4, 1.6, Math.abs(yaw)), y = clamp(yaw, -1.15, 1.15) * a, t2 = clamp(-Math.asin(v2.y), -0.7, 0.8) * a; P.lq[3].multiply(Pose.euler(t2 * 0.4, y * 0.42, 0, q1)); P.lq[4].multiply(Pose.euler(t2 * 0.6, y * 0.58, 0, q1));
    } P.settle();
    const w = this.life, beat = t * this.beat; for (const s of ['L', 'R']) {
      const j = S[s], side = j.k, up = clamp(v2.copy(q[j.elb]).sub(q[j.sho]).applyQuaternion(q1.copy(qc).invert()).y / 0.29 + 0.5, 0, 1.5); c['sh' + s] = 0.42 * up;
    }
    P.shoulders(c.shL, c.shR, 0, 0);
    for (const s of ['L', 'R']) {
      const j = S[s], g = P.hand[s], side = j.k, sh = P.p[B['arm' + s]]; g.p.copy(q[j.hand]); v2.copy(q[j.hand]).sub(q[j.sho]).normalize(); v3.copy(q[j.elb]).sub(q[j.sho]); v3.addScaledVector(v2, -v3.dot(v2)); // how far, and which way, the elbow sticks out
      v4.set(side * 0.35, -0.2, 1).applyQuaternion(qc).multiplyScalar(0.035).add(v3); g.pole.copy(this.pole[s].lerp(v4, 1 - Math.exp(-dt * 16)));
      if (w > 0.02) { const f = beat + (s === 'L' ? 0 : 2.1 + this.seed); FLAIL.E = (this.wet ? 1.7 : 1.95) + 0.95 * sin(f); FLAIL.A = 1.0 + 0.7 * cos(f); FLAIL.B = 0.35 + 0.35 * sin(f * 1.3 + 1); P.armGoal(s, FLAIL.E, FLAIL.A, 0.3, FLAIL.B, 0.4, 0.3 * sin(f + 1), 0, this.goal); g.p.lerp(this.goal.p, w); g.pole.normalize().lerp(this.goal.pole, w); }
      v2.copy(g.p).sub(sh); const L = v2.length(), most = (P.len.ua + P.len.fa) * 0.985; if (L > most) g.p.copy(sh).addScaledVector(v2, most / L);
      // the hand lags behind the forearm
      v3.copy(g.p).sub(sh).normalize().addScaledVector(g.pole, -0.5 / max(0.05, g.pole.length())).normalize(); if (this.trail[s].lengthSq() < 0.01) this.trail[s].copy(v3); this.trail[s].lerp(v3, 1 - Math.exp(-dt * 13)); v3.copy(this.trail[s]).normalize(); v4.copy(g.pole).negate(); const palm = v2.crossVectors(v4, v3).multiplyScalar(side); if (palm.lengthSq() < 1e-6) palm.set(-side, 0, 0).applyQuaternion(qc); handQuat(s, v3, palm, g.q);
    }
    for (const s of ['L', 'R']) {
      const j = S[s], g = P.foot[s], side = j.k, hip = v4.copy(P.rel[B['thigh' + s]]).applyQuaternion(P.q[B.hips]).add(P.p[B.hips]); g.p.copy(q[j.foot]); v2.copy(q[j.foot]).sub(q[j.hip]).normalize(); v3.copy(q[j.knee]).sub(q[j.hip]); v3.addScaledVector(v2, -v3.dot(v2)); g.pole.set(side * 0.18, 0, -1).applyQuaternion(P.q[B.hips]).multiplyScalar(0.03).add(v3);
      if (w > 0.02) { const f = beat * 1.15 + (s === 'L' ? 0 : PI); v1.set(side * 0.05, -0.62 + 0.17 * max(0, sin(f)), -0.12 + 0.42 * cos(f)).applyQuaternion(P.q[B.hips]).add(hip); g.p.lerp(v1, w * 0.9); g.pole.normalize().lerp(v2.set(side * 0.1, 0.25, -1).applyQuaternion(P.q[B.hips]), w); }
      // foot at right angles to the shin, toes hanging
      v2.copy(g.p).sub(hip).normalize().addScaledVector(g.pole, 0.35 / max(0.05, g.pole.length())).negate().normalize(); v3.copy(g.pole).negate(); v1.crossVectors(v2, g.pole).negate(); if (v1.lengthSq() < 1e-7) v1.set(1, 0, 0).applyQuaternion(P.q[B.hips]); frame(v1, v2, g.q); g.q.multiply(Pose.euler(lerp(0.5, 0.75, this.air) + 0.25 * w * sin(beat + side), -side * 0.3 * (1 - this.air), 0, q1)); g.toe = 0;
    }
    this.feel(c, still);
  }
  /** What the face and the fingers make of it. */
  feel(c, still) {
    const { t, rest, seed } = this, scared = clamp(this.air * 1.4) * (this.landed ? 0.6 : 1); express(c, rest > 0.3 ? 'dazed' : 'groan', 1); express(c, 'scream', scared); c.jaw = lerp(c.jaw, 0.9 + 0.2 * sin(t * 9), scared); if (this.body.stuck) { express(c, 'fear', 0.9); c.jaw = 0.3 + 0.2 * sin(t * 5); }
    if (this.hurt > 0.05) express(c, 'pain', min(1, this.hurt * 2)); c.eyeY = rest > 0.3 && !still ? 0.35 * sin(t * 2.1) : 0; c.eyeP = rest > 0.3 && !still ? 0.25 * cos(t * 1.7) : 0; const open = max(this.life, 0.25); c.thL = c.thR = 0.35 - 0.2 * open; c.ixL = c.ixR = 0.5 - 0.42 * open; c.fgL = c.fgR = 0.65 - 0.55 * open; c.splay = open;
    // Lying there: a thumb goes up, to let everybody know, and comes down again.
    this.ok = seed > 0.35 ? hump(rest, 0.7, 1.15, 1.7, 2.1) : 0; if (this.ok > 0.3) { c.thR = -0.45; c.ixR = 1.3; c.fgR = 1.35; }
  }
}
/** Which way up they ended, and which way they should face when they get up (yaw), from the points alone. */
export function lyingDown(b) { const p = b.p, at = (i, o) => o.fromArray(p, i * 3); at(4, x1).sub(at(3, v1)); at(CHEST, y1).sub(at(HIPS, v1)); z1.crossVectors(x1, y1); const back = z1.y < 0, s = back ? -1 : 1; v2.copy(at(HEAD, v1)).sub(at(HIPS, v3)).multiplyScalar(s); return { from: back ? 'back' : 'front', yaw: Math.hypot(v2.x, v2.z) > 0.15 ? Math.atan2(-v2.x, -v2.z) : 0 }; }
