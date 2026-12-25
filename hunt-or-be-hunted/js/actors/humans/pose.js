// The skeleton solver. Body channels + hand and foot goals in, one rotation and position per bone out, all in the person's own space
// (metres, feet at y = 0, facing -Z). Forward kinematics for the trunk, two-bone IK for the limbs. No allocation after construction.
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math.js';
import { BONES, BONE as B, SHOULDER, ELBOW, WRIST, ARM_DIR, PALM_DIR } from './rig.js';

const { Vector3: V, Quaternion: Q, Matrix4: M } = THREE, NB = BONES.length, PARENT = BONES.map((b) => (b.parent ? B[b.parent] : -1)), SMALL = BONES.flatMap((b, i) => (/^(jaw|lip|brow|lid|eye|mouth|cheek|thu|ind|fin)/.test(b.name) ? i : []));
const v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), v6 = new V(), q1 = new Q(), q2 = new Q(), m1 = new M(), m2 = new M(), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);

/** Every number an action can set. Angles in radians, lengths in metres. Pitch + = bend forward / look down, yaw + = turn left, roll + = lean left. */
export const CHANNELS = ('hx hy hz hYaw hPitch hRoll spP spY spR chP chY chR neP neY neR hdP hdY hdR shL shR prL prR ' +
  'aLE aLA aLT aLB aLR aLP aLD aLS aRE aRA aRT aRB aRR aRP aRD aRS fLx fLy fLz fLYaw fLP fLK fRx fRy fRz fRYaw fRP fRK hipF ' +
  'thL ixL fgL thR ixR fgR splay jaw wide smile sneer pout puff brow worry lidU lidD wink eyeY eyeP lookK').split(' ');
export class Channels {
  constructor() { for (const k of CHANNELS) this[k] = 0; this.rest(); }
  /** Standing at ease, arms hanging. */
  rest() { for (const k of CHANNELS) this[k] = 0; this.lidU = this.lidD = this.lookK = 1; this.thL = this.thR = 0.35; this.ixL = this.ixR = 0.4; this.fgL = this.fgR = 0.55; this.aLE = this.aRE = 0.07; this.aLA = this.aRA = 1.35; this.aLB = this.aRB = 0.24; this.aLT = this.aRT = 0.35; this.fLYaw = this.fRYaw = 0.14; return this; }
  /** k of the way toward another set. */
  mix(o, k) { for (const n of CHANNELS) this[n] += (o[n] - this[n]) * k; }
}
/** The bones between hips and head, whose rotations hand over smoothly from one action to the next. */
export const TRUNK = ['hips', 'spine', 'chest', 'neck', 'head'];
/** How far relaxed shoulders hang below the rest pose, in radians. */
export const DROOP = 0.17;

/** A hand goal in person space: where the wrist is, how the hand is turned, which way the elbow points. */
export class Goal { constructor() { this.p = new V(); this.q = new Q(); this.pole = new V(); } copy(o) { this.p.copy(o.p); this.q.copy(o.q); this.pole.copy(o.pole); return this; } }

const basis = (out, a, b, c) => { m1.makeBasis(a, b, c); return out.setFromRotationMatrix(m1); };
// Rest frames: along the limb, the way the joint folds, and their cross product.
const frameQ = (() => { const f = new V(); return (out, along, fold) => { v5.copy(along).normalize(); f.copy(fold).addScaledVector(v5, -fold.dot(v5)).normalize(); v6.crossVectors(v5, f); return basis(out, v5, f, v6); }; })();
const side = (k) => ({ along: new V(ARM_DIR[0] * k, ARM_DIR[1], 0), palm: new V(PALM_DIR[0] * k, PALM_DIR[1], 0) });
const REST = {}; for (const [s, k] of [['L', -1], ['R', 1]]) { const r = side(k), a = new Q(), h = new Q(); frameQ(a, r.along, new V(0, 0, -1)); frameQ(h, r.along, r.palm); const t = new Q(), n = new Q(); REST[s] = { arm: a.clone().invert(), hand: h.clone().invert(), k, thigh: null, along: r.along, palm: r.palm }; frameQ(t, new V(0.007 * k, -0.43, -0.012), new V(0, 0, 1)); frameQ(n, new V(0.006 * k, -0.415, 0.03), new V(0, 0, 1)); REST[s].thigh = t.invert(); REST[s].shin = n.invert(); }
/** Hand rotation that points the fingers along `along` with the palm facing `palm` (person space). */
export function handQuat(s, along, palm, out) { frameQ(out, along, palm); return out.multiply(REST[s].hand); }

/** Where the fingers, the palm and the thumb of a hand with rotation q point. */
export function handAxes(s, q, along, palm, thumb) { along.copy(REST[s].along).applyQuaternion(q); palm.copy(REST[s].palm).applyQuaternion(q); thumb.crossVectors(along, palm); if (s === 'L') thumb.negate(); }

export class Pose {
  constructor() {
    this.p = BONES.map((b) => new V(...b.pos)); this.q = BONES.map(() => new Q()); this.s = new Float32Array(NB).fill(1); this.rest = BONES.map((b) => new V(...b.pos)); this.rel = BONES.map(() => new V());
    this.hand = { L: new Goal(), R: new Goal() }; this.foot = { L: { p: new V(), q: new Q(), pole: new V(), toe: 0 }, R: { p: new V(), q: new Q(), pole: new V(), toe: 0 } }; this.fold = { elbL: 0, elbR: 0, kneL: 0, kneR: 0 }; this.lq = TRUNK.map(() => new Q()); this.hp = new V(); this.build(0, 0);
  }
  /** Body type moves joints: woman 0..1, heavy 0..1. */
  build(fem, fat) {
    const dx = -0.022 * fem + 0.008 * fat; this.fem = fem; this.fat = fat;
    BONES.forEach((b, i) => { const r = this.rest[i].set(...b.pos), n = b.name; if (/^(arm|fore|twist|hand|thu|ind|fin)/.test(n)) r.x += dx * Math.sign(r.x); });
    BONES.forEach((b, i) => { this.rel[i].copy(this.rest[i]); if (PARENT[i] >= 0) this.rel[i].sub(this.rest[PARENT[i]]); });
    const len = (a, b) => this.rest[B[a]].distanceTo(this.rest[B[b]]); this.len = { ua: len('armR', 'foreR'), fa: len('foreR', 'handR'), th: len('thighR', 'shinR'), sh: len('shinR', 'footR') };
  }
  /** Put bone i on its parent with an extra local rotation. */
  hang(i, lq) { const p = PARENT[i]; this.p[i].copy(this.rel[i]).applyQuaternion(this.q[p]).add(this.p[p]); this.q[i].copy(this.q[p]); if (lq) this.q[i].multiply(lq); return this.q[i]; }
  static euler(pitch, yaw, roll, out = q1) { out.setFromAxisAngle(Y, yaw); if (pitch) out.multiply(q2.setFromAxisAngle(X, -pitch)); if (roll) out.multiply(q2.setFromAxisAngle(Z, roll)); return out; }

  /** Trunk, neck and head from channels: first the local rotations (lq, hp), which the caller may still bend, then forward kinematics. */
  trunk(c) {
    this.hp.set(c.hx, this.rest[B.hips].y + c.hy, this.rest[B.hips].z + c.hz); const q = this.lq; Pose.euler(c.hPitch, c.hYaw, c.hRoll, q[0]); Pose.euler(c.spP, c.spY, c.spR, q[1]); Pose.euler(c.chP, c.chY, c.chR, q[2]); Pose.euler(c.neP, c.neY, c.neR, q[3]); Pose.euler(c.hdP, c.hdY, c.hdR, q[4]);
  }
  settle() { this.p[B.hips].copy(this.hp); this.q[B.hips].copy(this.lq[0]); this.hang(B.spine, this.lq[1]); this.hang(B.chest, this.lq[2]); this.hang(B.neck, this.lq[3]); this.hang(B.head, this.lq[4]); }
  /** A point given in rest-pose coordinates, carried along by bone i. */
  carry(i, x, y, z, out) { const r = this.rest[i]; return out.set(x - r.x, y - r.y, z - r.z).applyQuaternion(this.q[i]).add(this.p[i]); }
  /** Collar bones: up and forward in radians. Left alone they hang a little. */
  shoulders(upL, upR, fwdL, fwdR) { for (const [s, k, up, fw] of [['L', -1, upL, fwdL], ['R', 1, upR, fwdR]]) { q1.setFromAxisAngle(Z, k * (up - DROOP)).multiply(q2.setFromAxisAngle(Y, k * fw)); this.hang(B['clav' + s], q1); this.p[B['arm' + s]].copy(this.rel[B['arm' + s]]).applyQuaternion(this.q[B['clav' + s]]).add(this.p[B['clav' + s]]); } }
  /** Turn arm channels (elevation, azimuth, twist, elbow, forearm roll, wrist) into a hand goal, hanging off the chest. */
  armGoal(s, E, A, T, bend, roll, wp, wd, out, swing = 0) {
    const k = REST[s].k, cq = this.q[B.chest], sh = this.p[B['arm' + s]]; const cE = Math.cos(E), sE = Math.sin(E), sA = Math.sin(A) * k, cA = Math.cos(A);
    const al = v1.set(sE * sA, -cE, -sE * cA), ax = v2.set(cA, 0, -sA); // rotation axis of the lift; folding direction starts at -Z and is carried along
    const fd = v3.set(0, 0, -1).applyAxisAngle(ax, E); fd.applyAxisAngle(al, k * T); fd.addScaledVector(al, -fd.dot(al)).normalize(); if (swing) { al.applyAxisAngle(X, swing); fd.applyAxisAngle(X, swing); }
    out.pole.copy(fd).multiplyScalar(-1); const fa = v4.copy(al).multiplyScalar(Math.cos(bend)).addScaledVector(fd, Math.sin(bend)); out.p.copy(al).multiplyScalar(this.len.ua).addScaledVector(fa, this.len.fa); out.p.applyQuaternion(cq).add(sh);
    // hand: thumb toward the fold at rest, then roll about the forearm, then flex the wrist
    const up = fd.multiplyScalar(Math.cos(bend)).addScaledVector(al, -Math.sin(bend)); const palm = al.crossVectors(up, fa).multiplyScalar(k); palm.applyAxisAngle(fa, -k * roll); const thumb = ax.crossVectors(fa, palm).multiplyScalar(k);
    if (wp) { fa.applyAxisAngle(thumb, k * wp); palm.applyAxisAngle(thumb, k * wp); } if (wd) { fa.applyAxisAngle(palm, -k * wd); } handQuat(s, fa, palm, out.q); out.q.premultiply(cq); out.pole.applyQuaternion(cq); return out;
  }
  /** Shoulder to wrist. Clavicles have already been placed. */
  arm(s, g) {
    const { ua, fa } = this.len, a = B['arm' + s], f = B['fore' + s], t = B['twist' + s], h = B['hand' + s], S = this.p[a]; const d = v1.copy(g.p).sub(S); let L = d.length(); const max = (ua + fa) * 0.9985, min = Math.abs(ua - fa) + 0.03; if (L < 1e-5) { d.set(0, -1, 0); L = 1e-5; } d.divideScalar(L); const R = clamp(L, min, max);
    const pole = v2.copy(g.pole).addScaledVector(d, -g.pole.dot(d)); if (pole.lengthSq() < 1e-8) pole.set(0, 0, 1).addScaledVector(d, -d.z); pole.normalize(); const ca = clamp((ua * ua + R * R - fa * fa) / (2 * ua * R), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const E = this.p[f].copy(S).addScaledVector(d, ca * ua).addScaledVector(pole, sa * ua), W = this.p[h].copy(S).addScaledVector(d, R); const al = v3.copy(E).sub(S), fo = v4.copy(W).sub(E); this.fold['elb' + s] = Math.acos(clamp(al.dot(fo) / (ua * fa), -1, 1));
    const fd = v2.multiplyScalar(-1); frameQ(this.q[a], al, fd).multiply(REST[s].arm); frameQ(this.q[f], fo, fd).multiply(REST[s].arm); this.q[h].copy(g.q);
    // half the hand's twist about the forearm goes into the sleeve above the wrist
    q1.copy(this.q[f]).invert().multiply(g.q); const ax = REST[s].along, tw = q2.set(ax.x * (q1.x * ax.x + q1.y * ax.y + q1.z * ax.z), ax.y * (q1.x * ax.x + q1.y * ax.y + q1.z * ax.z), ax.z * (q1.x * ax.x + q1.y * ax.y + q1.z * ax.z), q1.w); if (tw.lengthSq() < 1e-8) tw.set(0, 0, 0, 1); tw.normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); q1.identity().slerp(tw, 0.62); this.p[t].copy(E).lerp(W, 0.5); this.q[t].copy(this.q[f]).multiply(q1);
  }
  fingers(s, thumb, index, grip, splay = 0) {
    const k = REST[s].k, al = REST[s].along, pa = REST[s].palm, side = v1.set(0, 0, -1); // side = toward the thumb at rest; curling turns `along` into `palm`
    const curl = (n, a, spread = 0) => { q1.setFromAxisAngle(side, k * a); if (spread) q1.multiply(q2.setFromAxisAngle(pa, -k * spread)); this.hang(B[n + s], q1); };
    const ax = v2.copy(al).multiplyScalar(0.75).addScaledVector(pa, 0.5).normalize(); q1.setFromAxisAngle(ax, -k * thumb * 0.75).multiply(q2.setFromAxisAngle(side, k * thumb * 0.25)); this.hang(B['thuA' + s], q1); this.hang(B['thuB' + s], q1.setFromAxisAngle(ax, -k * thumb * 0.8));
    curl('indA', index * 0.95, splay * 0.22); curl('indB', index * 1.25); curl('finA', grip * 0.98, -splay * 0.1); curl('finB', grip * 1.35);
  }
  /** Hip to ankle. goal.pole = where the knee points. */
  leg(s, g) {
    const { th, sh } = this.len, a = B['thigh' + s], f = B['shin' + s], h = B['foot' + s]; this.hang(a); const S = this.p[a], d = v1.copy(g.p).sub(S); let L = d.length(); if (L < 1e-5) { d.set(0, -1, 0); L = 1e-5; } d.divideScalar(L); const R = clamp(L, 0.2, (th + sh) * 0.9992);
    const pole = v2.copy(g.pole).addScaledVector(d, -g.pole.dot(d)); if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1); pole.normalize(); const ca = clamp((th * th + R * R - sh * sh) / (2 * th * R), -1, 1), sa = Math.sqrt(1 - ca * ca); const K = this.p[f].copy(S).addScaledVector(d, ca * th).addScaledVector(pole, sa * th), W = this.p[h].copy(S).addScaledVector(d, R);
    const al = v3.copy(K).sub(S), fo = v4.copy(W).sub(K), fd = v2.multiplyScalar(-1); this.fold['kne' + s] = Math.acos(clamp(al.dot(fo) / (th * sh), -1, 1)); frameQ(this.q[a], al, fd).multiply(REST[s].thigh); frameQ(this.q[f], fo, fd).multiply(REST[s].shin); this.q[h].copy(g.q); this.hang(B['toe' + s], g.toe ? q1.setFromAxisAngle(X, g.toe) : null);
  }
  /** Nobody sees a finger or an eyebrow move from far away, but the simplest mesh still hangs on some of those bones. */
  rigid() { for (const i of SMALL) this.hang(i); }
  /** Muscles of the face. All inputs roughly 0..1 (smile, brow, eyeY, eyeP signed). */
  face(c) {
    const h = B.head, j = clamp(c.jaw, 0, 1.15); this.hang(B.jaw, Pose.euler(-0.055 + 0.6 * j, 0, 0, q1)); this.p[B.jaw].addScaledVector(v1.set(0, -0.006 * j, -0.004 * j).applyQuaternion(this.q[h]), 1);
    const at = (n, x, y, z) => { this.hang(B[n]); this.p[B[n]].add(v1.set(x, y, z).applyQuaternion(this.q[h])); }; at('lipU', 0, 0.0035 * c.sneer + 0.003 * j - 0.0015 * c.pout, -0.006 * c.pout); this.hang(B.lipD); this.p[B.lipD].add(v1.set(0, -0.0045 * c.sneer * 0.6 - 0.002 * j + 0.001 * c.pout, -0.006 * c.pout).applyQuaternion(this.q[B.jaw]));
    at('browC', 0, 0.007 * c.brow + 0.006 * c.worry - (c.brow < 0 ? 0.003 * -c.brow : 0), 0);
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      at('mouth' + s, k * (0.007 * c.wide - 0.008 * c.pout), 0.008 * c.smile - 0.02 * j, 0.004 * c.wide + 0.003 * j - 0.004 * c.pout); at('cheek' + s, k * (0.013 * c.puff + 0.002 * c.wide), 0.006 * Math.max(0, c.smile) + 0.003 * c.sneer - 0.006 * j, -0.007 * c.puff + 0.003 * j); at('brow' + s, 0, 0.0105 * c.brow - 0.004 * c.worry, 0);
      this.hang(B['eye' + s], Pose.euler(c.eyeP, c.eyeY, 0)); const open = s === 'L' ? 1 - c.wink : 1, U = clamp(c.lidU * open, 0, 1.6), D = clamp(c.lidD * (0.5 + 0.5 * open), 0, 1.4); this.hang(B['lidU' + s], q1.setFromAxisAngle(X, (U - 1) * (U < 1 ? 0.56 : 0.42))); this.hang(B['lidD' + s], q1.setFromAxisAngle(X, (1 - D) * (D < 1 ? 0.16 : 0.26)));
    }
  }
  /** Column-major matrices for the shader: rest space -> posed. */
  write(a) {
    for (let i = 0; i < NB; i++) { const q = this.q[i], p = this.p[i], r = this.rest[i], s = this.s[i], x = q.x, y = q.y, z = q.z, w = q.w, o = i * 16, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const a0 = (1 - yy - zz) * s, a1 = (xy + wz) * s, a2 = (xz - wy) * s, a4 = (xy - wz) * s, a5 = (1 - xx - zz) * s, a6 = (yz + wx) * s, a8 = (xz + wy) * s, a9 = (yz - wx) * s, a10 = (1 - xx - yy) * s; a[o] = a0; a[o + 1] = a1; a[o + 2] = a2; a[o + 3] = 0; a[o + 4] = a4; a[o + 5] = a5; a[o + 6] = a6; a[o + 7] = 0; a[o + 8] = a8; a[o + 9] = a9; a[o + 10] = a10; a[o + 11] = 0; a[o + 12] = p.x - (a0 * r.x + a4 * r.y + a8 * r.z); a[o + 13] = p.y - (a1 * r.x + a5 * r.y + a9 * r.z); a[o + 14] = p.z - (a2 * r.x + a6 * r.y + a10 * r.z); a[o + 15] = 1; }
  }
}
