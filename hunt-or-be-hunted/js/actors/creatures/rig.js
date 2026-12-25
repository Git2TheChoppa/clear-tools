// The skeleton at work: spine and neck from a handful of angles, legs by inverse kinematics onto feet that stay planted in the world.
// Everything is solved in model space (metres, facing -Z, unscaled) and written straight into the skinning matrices, so there are no bone
// objects in the scene graph and no per-frame allocation. Rotations are column-major 3x3 blocks inside one Float64Array per animal.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../../core/math.js';

const { sin, cos, sqrt, atan2, hypot, max, min, abs, PI, floor } = Math;
const acosc = (x) => Math.acos(x < -1 ? -1 : x > 1 ? 1 : x);

// ---------- 3x3 rotation blocks ----------
/** Yaw about Y, then pitch about X (positive lifts the nose), then roll about Z. */
function euler(R, o, pitch, yaw, roll) { const a = cos(pitch), b = sin(pitch), c = cos(yaw), d = sin(yaw), e = cos(roll), f = sin(roll); R[o] = c * e + d * f * b; R[o + 1] = a * f; R[o + 2] = c * f * b - d * e; R[o + 3] = d * e * b - c * f; R[o + 4] = a * e; R[o + 5] = d * f + c * e * b; R[o + 6] = a * d; R[o + 7] = -b; R[o + 8] = a * c; }
function mul(R, o, A, p, B, q) { for (let c = 0; c < 9; c += 3) { const x = B[q + c], y = B[q + c + 1], z = B[q + c + 2]; const u = A[p] * x + A[p + 3] * y + A[p + 6] * z, v = A[p + 1] * x + A[p + 4] * y + A[p + 7] * z, w = A[p + 2] * x + A[p + 5] * y + A[p + 8] * z; R[o + c] = u; R[o + c + 1] = v; R[o + c + 2] = w; } }
const tmp = new Float64Array(27);
/** Orthonormal frame with its first axis along (x,y,z) and its third as close to n as possible. */
function basis(R, o, x, y, z, nx, ny, nz) { let l = 1 / (hypot(x, y, z) || 1); x *= l; y *= l; z *= l; const d = nx * x + ny * y + nz * z; nx -= d * x; ny -= d * y; nz -= d * z; l = 1 / (hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l; R[o] = x; R[o + 1] = y; R[o + 2] = z; R[o + 3] = ny * z - nz * y; R[o + 4] = nz * x - nx * z; R[o + 5] = nx * y - ny * x; R[o + 6] = nx; R[o + 7] = ny; R[o + 8] = nz; }
function transpose(R, o) { let t = R[o + 1]; R[o + 1] = R[o + 3]; R[o + 3] = t; t = R[o + 2]; R[o + 2] = R[o + 6]; R[o + 6] = t; t = R[o + 5]; R[o + 5] = R[o + 7]; R[o + 7] = t; }

// ---------- pose ----------
const FIELDS = ['y', 'x', 'z', 'pitch', 'yaw', 'roll', 'pivot', 'arch', 'bend', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'jawSide', 'lip', 'earL', 'earR', 'tail', 'tailSide', 'lid', 'wink', 'wide', 'gazeX', 'gazeY', 'cross', 'blade', 'breath', 'down', 'mouth', 'level'];
const LEG = FIELDS.length, PER = 8;
/**
 * A body posture as numbers that can be blended. Angles in radians away from the sculpted stance, positive pitch lifts the nose; metres otherwise.
 * cross turns both eyes toward the nose, wink closes the left one further. down 0..1 hands the neck to a solver that puts the mouth at height `mouth`. level 0..1: how much the body follows the ground.
 */
export class Pose {
  constructor() { this.v = new Float32Array(LEG + 4 * PER); }
  clear() { this.v.fill(0); this.v[FIELDS.indexOf('level')] = 1; return this; }
  /** Leg i (0 front left, 1 front right, 2 hind left, 3 hind right) leaves its gait and goes where the pose says, relative to the sculpted foot. */
  leg(i, w, x, y, z, foot = 0, flex = 0) { const o = LEG + i * PER, v = this.v; v[o] = w; v[o + 1] = x; v[o + 2] = y; v[o + 3] = z; v[o + 4] = foot; v[o + 5] = flex; }
  /** Where a standing foot would like to be, relative to the sculpted stance. x is outward. */
  stand(i, x, z) { const o = LEG + i * PER; this.v[o + 6] += i & 1 ? x : -x; this.v[o + 7] += z; }
}
FIELDS.forEach((k, i) => Object.defineProperty(Pose.prototype, k, { get() { return this.v[i]; }, set(x) { this.v[i] = x; } }));

// ---------- what all animals of one species share ----------
/** Turn the baked bone list into index tables and rest-pose leg geometry. legs: [{bones, kind: 'fore'|'hind'|'plant', bend, root, foot: contact point, toe, heel}] */
export function makeLayout(pack, K) {
  const at = { fx: 0 }, n = pack.bones.length + 1, rest = new Float64Array(n * 3); pack.bones.forEach((b, i) => { at[b.name] = i + 1; rest.set(b.pos, (i + 1) * 3); });
  const legs = K.legs(pack).map((q) => {
    const ids = q.bones.map((b) => at[b]), J = ids.map((i) => [...rest.subarray(i * 3, i * 3 + 3)]), up = q.kind === 'fore' || q.scap ? 1 : 0, A = J[up], F = J[J.length - 1]; const l = { ...q, ids, up, root: at[q.root] ?? at.hips, rest: J, frames: new Float64Array(J.length * 9), out: [] };
    basis(tmp, 0, F[0] - A[0], F[1] - A[1], F[2] - A[2], 1, 0, 0); const e1 = [...tmp.subarray(0, 3)], n0 = [...tmp.subarray(6, 9)], e2 = [n0[1] * e1[2] - n0[2] * e1[1], n0[2] * e1[0] - n0[0] * e1[2], n0[0] * e1[1] - n0[1] * e1[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const P = J.slice(up).map((j) => { const r = [j[0] - A[0], j[1] - A[1], j[2] - A[2]]; return [dot(r, e1), dot(r, e2), dot(r, n0)]; }), seg = (i) => { const x = P[i + 1][0] - P[i][0], y = P[i + 1][1] - P[i][1]; return { l: hypot(x, y), a: atan2(y, x) }; }; l.off = P.map((p) => p[2]);
    const s = P.slice(1).map((_, i) => seg(i)); l.len = s.map((q) => q.l); l.ang = s.map((q) => q.a); l.span = hypot(F[0] - A[0], F[1] - A[1], F[2] - A[2]);
    if (q.kind === 'fore') l.fold = l.ang[1] - l.ang[2]; if (q.kind === 'hind') l.fold = l.ang[2] - l.ang[0];
    for (let i = up; i < J.length - 1; i++) { const a = J[i], b = J[i + 1]; basis(l.frames, i * 9, b[0] - a[0], b[1] - a[1], b[2] - a[2], 1, 0, 0); transpose(l.frames, i * 9); }
    if (up) { const a = J[0], b = J[1]; l.blade = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; }
    l.max = q.kind === 'fore' ? l.len[0] + sqrt(l.len[1] ** 2 + l.len[2] ** 2 + 2 * l.len[1] * l.len[2] * cos(l.fold)) : q.kind === 'hind' ? sqrt(l.len[0] ** 2 + l.len[2] ** 2 + 2 * l.len[0] * l.len[2] * cos(l.fold)) + l.len[1] : l.len[0] + l.len[1]; l.full = l.len.reduce((p, q) => p + q); l.max = min(l.max * 0.996, l.full * 0.98); return l;
  });
  return { n, at, rest, legs, meta: pack.meta, K, legLen: K.legLen, fore: (legs[0].foot[2] + legs[1].foot[2]) / 2, hind: (legs[2].foot[2] + legs[3].foot[2]) / 2 };
}

const S3 = new Float64Array(3), F3 = new Float64Array(3), J3 = new Float64Array(15);
const tab = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x < T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };

export class Rig {
  constructor(G, L) {
    this.G = G; this.L = L; const n = L.n; this.R = new Float64Array(n * 9); this.T = new Float64Array(n * 3); for (let i = 0; i < n; i++) { euler(this.R, i * 9, 0, 0, 0); this.T.set(L.rest.subarray(i * 3, i * 3 + 3), i * 3); }
    const bones = Array.from({ length: n }, () => null), inv = Array.from({ length: n }, () => IDENT); this.skeleton = new THREE.Skeleton(bones, inv); this.skeleton.computeBoneTexture(); this.M = this.skeleton.boneMatrices; this.fx = this.M.subarray(0, 16); this.skeleton.update = () => {};
    this.want = new Pose().clear(); this.out = new Pose().clear(); this.gap = new Pose(); this.gap.v.fill(0); this.fade = this.fadeLegs = 0; this.fadeT = 1;
    this.feet = L.legs.map((l) => ({ x: 0, y: 0, z: 0, ground: 0, yaw: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, up: false, s: 0, step: false, early: false, odd: false, load: 1, mx: 0, my: 0, mz: 0, foot: 0, flex: 0, myaw: 0, floor: 0, l }));
    this.phase = 0; this.offs = Float64Array.from(L.K.gait.walkOff); this.gait = 0; this.v = 0; this.turn = 0; this.moving = 0; this.w = [1, 0, 0]; this.stride = 1; this.duty = 0.65;
    this.gx = this.gy = this.gz = 0; this.vx = this.vz = 0; this.fresh = true; this.wound = this.spin = this.loose = 0; this.rest = 0; this.veer = 0; this.slope = this.tilt = this.rise = this.sag = 0; this.gyaw = this.gpitch = this.groll = this.wade = this.freq = 0;
  }
  /** Start blending from whatever is on screen to the next posture. Legs get a little longer, they have further to go. */
  cut(time) { const a = this.out.v, b = this.gap.v, w = this.want.v; for (let i = 0; i < a.length; i++) b[i] = a[i] - w[i]; this.fade = this.fadeLegs = 1; this.fadeT = max(0.01, time); }
  blend(dt) { this.fade = max(0, this.fade - dt / this.fadeT); this.fadeLegs = max(0, this.fadeLegs - dt / max(0.24, this.fadeT)); const o = this.out.v, w = this.want.v, d = this.gap.v, f = smooth(0, 1, this.fade), g = smooth(0, 1, this.fadeLegs); for (let i = 0; i < o.length; i++) o[i] = w[i] + d[i] * (i < LEG ? f : g); }

  // ---------- group transform ----------
  /** Read where the caller has put the animal. If it was moved by hand (turned round or shifted within one step) the feet come along; with whip it is then seen whirling round in a fifth of a second. loose 0..1: tipped over so far that it no longer stands on its feet. */
  place(group, dt, whip) {
    group.updateWorldMatrix(true, false); const m = group.matrixWorld.elements, sc = hypot(m[0], m[1], m[2]) || 1, k = 1 / sc; this.sc = sc; const g = this.m || (this.m = new Float64Array(9)); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) g[c * 3 + r] = m[c * 4 + r] * k;
    const px = this.gx, pz = this.gz, dx = m[12] - px, dy = m[13] - this.gy, dz = m[14] - pz, d = hypot(dx, dz), yaw = atan2(g[6], g[8]), twist = wrapPi(yaw - this.gyaw), was = this.loose, loose = (this.loose = smooth(0.86, 0.62, g[4])), round = abs(twist) > 1; this.gx = m[12]; this.gy = m[13]; this.gz = m[14]; this.gyaw = yaw; this.gpitch = Math.asin(clamp(-g[7], -1, 1)); this.groll = atan2(g[1], g[4]);
    if (this.fresh || d > 3 + 30 * dt || abs(dy) > 6 + 30 * dt || (round && !whip && !loose && !was)) { this.fresh = true; this.spin = 0; this.wound = yaw; return; } this.wound += twist; this.spin = damp(this.spin, 0, 15, dt);          // wound: the heading without the jump at half a turn
    if (round || d > 0.15 + 45 * dt) {
      const c = cos(twist), s = sin(twist), turn = (f, x, z) => { const u = f[x] - px, v = f[z] - pz; f[x] = this.gx + u * c + v * s; f[z] = this.gz + v * c - u * s; }; if (round && !loose && !was) this.spin = wrapPi(this.spin - twist);
      for (const f of this.feet) { turn(f, 'x', 'z'); turn(f, 'fx', 'fz'); f.y += dy; f.fy += dy; f.ground = this.G.terrain.heightAt(f.x, f.z); f.yaw += twist; f.fyaw += twist; } const vx = this.vx; this.vx = vx * c + this.vz * s; this.vz = this.vz * c - vx * s;
    } else if (dt > 0) { const q = dt > 0.1 ? 1 : 1 - Math.exp(-14 * dt); this.vx += (dx / dt - this.vx) * q; this.vz += (dz / dt - this.vz) * q; }
  }
  worldX(x, y, z) { const g = this.m; return this.gx + this.sc * (g[0] * x + g[3] * y + g[6] * z); }
  worldY(x, y, z) { const g = this.m; return this.gy + this.sc * (g[1] * x + g[4] * y + g[7] * z); }
  worldZ(x, y, z) { const g = this.m; return this.gz + this.sc * (g[2] * x + g[5] * y + g[8] * z); }
  /** Height of the ground above the model's own floor, at a model-space point. */
  floor(x, z) { const h = this.G.terrain.heightAt(this.worldX(x, 0, z), this.worldZ(x, 0, z)); return (h - this.worldY(x, 0, z)) / (this.sc * max(0.5, this.m[4])); }

  // ---------- feet ----------
  /** Choose a gait for this speed and move every foot: planted feet stay put in the world, the others travel to where the body will need them. */
  walk(dt, speed, turn, near, gallop) {
    const { L, feet, sc, fresh } = this, Q = L.K.gait, O = this.out.v, tall = L.legLen, root = sqrt(tall / 1.3), size = (tall / 1.3) * (Q.long || 1), real = hypot(this.vx, this.vz), ease = (rate) => (fresh ? 1 : 1 - Math.exp(-rate * dt)); this.turn = turn; this.veer += (clamp(turn, -2.5, 2.5) - this.veer) * ease(9);
    // an animal that is pushed along faster than it means to go, or that is turning hard, has to step quicker to keep up with its own feet
    this.v = max(speed, fresh || speed <= 0 ? 0 : min(real * 0.9, speed + 3)) / sc; const go = this.v / root > 0.16, v = hypot(this.v, (max(0, abs(this.veer) - 0.6) * (L.hind - L.fore)) / 2), vn = v / root;
    let g = vn < Q.walk * (this.gait > 0 ? 0.92 : 1.08) ? 0 : vn < Q.trot * (this.gait > 1 ? 0.92 : 1.08) ? 1 : 2; if (gallop && vn > 2.4) g = 2; if (g === 1 && Q.noTrot) g = 0; this.gait = g; for (let i = 0; i < 3; i++) this.w[i] += ((i === g ? 1 : 0) - this.w[i]) * ease(6); this.moving += (clamp((this.v / root - 0.1) * 2.2) - this.moving) * ease(7);
    const stride = tab(Q.stride, vn) * size, duty = tab(Q.duty, vn), swing = 1 - duty, freq = go ? v / stride : 0, off = g === 0 ? Q.walkOff : g === 1 ? Q.trotOff : Q.runOff; this.stride = stride; this.duty = duty; this.freq = freq;
    if (go && this.rest > 0.25 && !fresh) this.phase = feet[2].mz > feet[3].mz ? 0 : 0.5; this.rest = go ? 0 : this.rest + dt; this.phase = (this.phase + dt * freq) % 1;
    // feet are planted for the claimed speed when posing afresh (a turntable, a photograph), from then on for the ground really covered
    if (fresh) { const k = go ? this.v * sc : 0; this.vx = -sin(this.gyaw) * k; this.vz = -cos(this.gyaw) * k; } const trust = fresh ? 1 : min(1, (v * sc * 1.15) / (real || 1)), vx = this.vx * trust, vz = this.vz * trust;
    const half = go ? (0.5 * duty) / freq : 0, slack = 0.58 * stride * duty + 0.08 * tall, hurry = max(5, (2.2 * freq) / swing), quick = 2.6 * max(v * sc, real) + 5 * root * sc, climb = fresh ? 99 : dt * (6 * root * sc + 0.6 * real); let busy = 0, worst = -1, far = 0; for (const f of feet) if (f.up) busy++;
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i], l = f.l, o = LEG + i * PER, rx = l.foot[0] + O[o + 6], rz = l.foot[2] + O[o + 7]; this.offs[i] = wrap01(this.offs[i] + wrapHalf(off[i] - this.offs[i]) * ease(5)); f.floor = O[o] > 0.01 && near ? this.floor(l.foot[0] + O[o + 1], l.foot[2] + O[o + 3]) * this.out.level : 0;
      if (O[o] > 0.97 || this.loose > 0.99) { this.plant(f, rx, rz, 0, 0, near); f.up = false; f.foot = f.flex = f.myaw = f.my = 0; f.mx = rx; f.mz = rz; f.load = 0.5; continue; }        // the pose has this leg
      const p = wrap01(this.phase - this.offs[i]), away = hypot(f.x - this.worldX(rx, 0, rz), f.z - this.worldZ(rx, 0, rz)) / sc; let ahead = 0, foot = 0, flex = 0;
      if (fresh) {
        const t = p / freq, up = go && p < swing; f.up = f.step = false; this.plant(f, rx, rz, go ? vx * (up ? -half - t : half - (p - swing) / freq) : 0, go ? vz * (up ? -half - t : half - (p - swing) / freq) : 0, near); if (up) { this.lift(f); f.s = p / swing; ahead = (swing - p) / freq + half; }
      } else {
        if (f.up && f.s >= 1) this.land(f, near);
        if (go) { // on the beat, or as soon as a foot is left too far behind. One that is late hurries, but none of them jumps
          if (f.up ? f.step : p < swing * 0.6 || away > slack) { this.lift(f); f.step = false; f.early = p > 1 - 0.6 * swing; f.odd = p >= swing && !f.early; } if (p < swing) f.early = false; if (f.up) { const left = f.odd ? 0 : (p < swing ? swing - p : f.early ? 1 - p + swing : 0) / freq; f.s = min(1, f.s + dt * min(hurry, (1 - f.s) / max(left, 1e-4))); ahead = left + half; }
        } else if (f.up) { if (!f.step) { this.lift(f); f.step = true; } f.s = min(1, f.s + (dt * (1 + 0.5 * abs(turn))) / (0.3 * sqrt(tall))); ahead = 0.12; }
        else { const d = away / tall + 0.12 * abs(f.yaw - this.wound); if (d > far) { far = d; worst = i; } }
      }
      if (f.up) { // aim at the spot the body will be over halfway through the coming stance
        const q = f.s, e = lerp(q, q * q * (3 - 2 * q), 0.8), a = this.veer * ahead, c = cos(a), s = sin(a), X = rx * c + rz * s, Z = rz * c - rx * s, tx = this.worldX(X, 0, Z) + vx * ahead, tz = this.worldZ(X, 0, Z) + vz * ahead, ty = near ? this.G.terrain.heightAt(tx, tz) : this.worldY(rx, 0, rz), mx = lerp(f.fx, tx, e) - f.x, mz = lerp(f.fz, tz, e) - f.z, most = fresh ? 1 : min(1, (dt * quick) / (hypot(mx, mz) || 1));
        const rise = f.step ? 0.07 : this.w[0] * Q.lift[0] + this.w[1] * Q.lift[1] + this.w[2] * Q.lift[2]; const my = lerp(f.fy, ty, e) + rise * tall * sc * (1 + this.wade) * Math.pow(sin(PI * Math.pow(q, 0.86)), 1.15) - f.y; f.x += mx * most; f.z += mz * most; f.y += clamp(my, -climb, climb); f.yaw = f.fyaw + (this.wound + a - f.fyaw) * e;
        // hoof: rolls over its toe as it leaves, folds back, opens again before it lands. Knee: folds most just after the middle of the swing
        foot = (f.step ? 0.35 : 1) * (q < 0.24 ? lerp(0.55, 1.05, q / 0.24) : q < 0.86 ? lerp(1.05, -0.14, smooth(0.24, 0.86, q)) : lerp(-0.14, 0, (q - 0.86) / 0.14)); flex = (f.step ? 0.45 : this.w[0] * Q.flex[0] + this.w[1] * Q.flex[1] + this.w[2] * Q.flex[2]) * Math.pow(max(0, sin(PI * min(1, q * 1.08))), 1.3); f.load = 0;
      } else { const q = go ? clamp((p - swing) / duty) : 0.5; foot = go ? 0.55 * smooth(0.76, 1, q) : 0; f.load = sin(PI * q); f.y += clamp(f.ground - f.y, -climb, climb); }
      const k = fresh ? 9 : 18 * dt; f.foot += clamp(foot - f.foot, -k, k); f.flex += clamp(flex - f.flex, -k, k); this.toModel(f, near); if (this.loose > 0) { const k = this.loose; f.mx = lerp(f.mx, rx, k); f.my *= 1 - k; f.mz = lerp(f.mz, rz, k); f.myaw *= 1 - k; }
    }
    if (!go && worst >= 0 && !fresh) { const tol = this.rest < 1.2 ? 0.07 : 0.115; if (far > tol && busy < (abs(turn) > 0.7 || far > 0.32 ? 2 : 1)) { const f = feet[worst]; if (!busy || (feet[3 - worst] || f).up) { this.lift(f); f.step = true; } } }
  }
  lift(f) { f.up = true; f.s = 0; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; }
  land(f, near) { f.up = false; f.ground = near ? this.G.terrain.heightAt(f.x, f.z) : f.y; }
  /** Put a foot down in the world at a model-space spot, dx and dz further on. */
  plant(f, x, z, dx, dz, near) { f.x = this.worldX(x, 0, z) + dx; f.z = this.worldZ(x, 0, z) + dz; f.y = f.ground = near ? this.G.terrain.heightAt(f.x, f.z) : this.worldY(x, 0, z); f.yaw = this.wound; }
  toModel(f, near) { const g = this.m, k = 1 / this.sc, x = (f.x - this.gx) * k, y = (f.y - this.gy) * k, z = (f.z - this.gz) * k; f.mx = g[0] * x + g[1] * y + g[2] * z; f.my = g[3] * x + g[4] * y + g[5] * z; f.mz = g[6] * x + g[7] * y + g[8] * z; if (!near && !f.up) f.my = 0; f.myaw = clamp(f.yaw - this.wound, -1.2, 1.2); }

  /** Lean the body with the ground it stands on, unless the caller has already tilted the whole model. */
  terrain(dt, near) {
    const L = this.L, w = near && this.m[4] > 0.75 ? this.out.level : 0; let p = 0, r = 0, y = 0;
    if (w > 0.01) { const a = L.legs[1].foot[0], b = L.legs[3].foot[0], f0 = this.floor(-a, L.fore), f1 = this.floor(a, L.fore), h0 = this.floor(-b, L.hind), h1 = this.floor(b, L.hind), F = (f0 + f1) / 2, H = (h0 + h1) / 2; p = clamp(atan2(F - H, L.hind - L.fore), -0.55, 0.55) * 0.92 * w; r = clamp(atan2((f1 - f0) / (2 * a) + (h1 - h0) / (2 * b), 2), -0.4, 0.4) * 0.45 * w; y = clamp((F + H) / 2, -0.5, 0.5) * w; }
    if (this.fresh) { this.slope = p; this.tilt = r; this.rise = y; } else { this.slope = damp(this.slope, p, 9, dt); this.tilt = damp(this.tilt, r, 7, dt); this.rise = damp(this.rise, y, 14, dt); }
  }

  // ---------- pose -> bones ----------
  hang(b, parent) { const r = this.L.rest, R = this.R, T = this.T, x = r[b * 3] - r[parent * 3], y = r[b * 3 + 1] - r[parent * 3 + 1], z = r[b * 3 + 2] - r[parent * 3 + 2], o = parent * 9; T[b * 3] = T[parent * 3] + R[o] * x + R[o + 3] * y + R[o + 6] * z; T[b * 3 + 1] = T[parent * 3 + 1] + R[o + 1] * x + R[o + 4] * y + R[o + 7] * z; T[b * 3 + 2] = T[parent * 3 + 2] + R[o + 2] * x + R[o + 5] * y + R[o + 8] * z; }
  /** Attach bone b to its parent and give it the parent's rotation times a local turn. */
  child(name, parent, pitch, yaw, roll) { const b = this.L.at[name]; if (b === undefined) return; const p = this.L.at[parent]; this.hang(b, p); euler(tmp, 0, pitch, yaw, roll); mul(this.R, b * 9, this.R, p * 9, tmp, 0); }

  /** p: the finished pose. s: {bellX, bellZ, tailZ, breath}: small things that are simulated rather than posed. */
  solve(dt, p, s) {
    const L = this.L, { at, rest, legs, K } = L, R = this.R, T = this.T, feet = this.feet, hips = at.hips, loin = at.loin, chest = at.chest;
    // trunk: turns about a pivot between the shoulders and the hips, the back arches and bends sideways
    const bp = p.pitch + this.slope, by = p.yaw, br = p.roll + this.tilt, py = rest[hips * 3 + 1], pz = p.pivot, y0 = p.y + this.rise;
    euler(R, hips * 9, bp + p.arch * 0.55, by - p.bend * 0.55, br); euler(R, loin * 9, bp, by, br); euler(R, chest * 9, bp - p.arch * 0.45, by + p.bend * 0.5, br * 0.9);
    const place = (sag) => { euler(tmp, 0, bp, by, br); const z = rest[hips * 3 + 2] - pz; T[hips * 3] = tmp[6] * z + p.x; T[hips * 3 + 1] = py + tmp[7] * z + y0 - sag; T[hips * 3 + 2] = pz + tmp[8] * z + p.z; this.hang(loin, hips); this.hang(chest, loin); };
    place(0);
    // A leg at full stretch pulls the body down rather than leaving the ground: how far the body has to come down for each foot that carries it
    let low = 0; for (let i = 0; i < legs.length; i++) { const l = legs[i], w = p.v[LEG + i * PER]; if (feet[i].up || w > 0.5) continue; this.goal(i, p); this.socket(l, F3, 0); const x = F3[0] - S3[0], z = F3[2] - S3[2]; low = max(low, (S3[1] - F3[1] - sqrt(max(0, l.max * l.max - x * x - z * z))) * (1 - w)); }
    low = min(low, 0.45 * L.legLen); this.sag = this.fresh ? low : damp(this.sag, low, low > this.sag ? 30 : 5, dt); if (this.sag > 0.001) place(this.sag);

    // neck and head: angles are kept against the horizon, so a slope or a rearing body does not swing the head with it
    const cp = bp - p.arch * 0.45, cy = by + p.bend * 0.5, keep = cp * 0.45; let nk = p.neck + keep; if (p.down > 0.01) nk = lerp(nk, this.reach(p), p.down); const hd = p.head + keep * 0.6, ny = p.neckYaw + p.headYaw, hr = p.headRoll + br * 0.4;
    const n1 = at.neck1, n2 = at.neck2, H = at.head; this.hang(n1, chest); euler(R, n1 * 9, lerp(cp, nk, 0.62), cy + ny * 0.34, br * 0.7 + hr * 0.2); this.hang(n2, n1); euler(R, n2 * 9, lerp(cp, nk, 1.0), cy + ny * 0.72, hr * 0.55 + br * 0.3); this.hang(H, n2); euler(R, H * 9, hd, cy + ny, hr);
    this.child('jaw', 'head', (K.ajar || 0) - p.jaw * K.jaw, p.jawSide * 0.35, p.jawSide); this.child('lip', 'head', p.lip * K.curl, 0, 0);
    for (let q = -1; q <= 1; q += 2) { const e = q < 0 ? p.earL : p.earR, sd = q < 0 ? 'L' : 'R'; this.child('ear' + sd, 'head', K.ear[0] * max(0, e) + K.earBack[0] * max(0, -e), q * (K.ear[1] * max(0, e) + K.earBack[1] * max(0, -e)), q * (K.ear[2] * max(0, e) + K.earBack[2] * max(0, -e))); this.child('eye' + sd, 'head', p.gazeY, p.gazeX + q * p.cross, 0); const a = min(1, p.lid + (q < 0 ? p.wink : 0)) * K.lid - p.wide * 0.22, t = K.tilt, b = at['lid' + sd]; if (b !== undefined) { this.hang(b, H); axis(tmp, 9, 0, -sin(t), -cos(t), q * a); mul(R, b * 9, R, H * 9, tmp, 9); } }
    if (at.bell !== undefined) { this.hang(at.bell, H); euler(R, at.bell * 9, hd * 0.3 - this.gpitch + s.bellX, cy + ny, hr * 0.3 - this.groll + s.bellZ); }
    if (at.flop !== undefined) { this.hang(at.flop, H); euler(tmp, 0, s.bellX * 1.4, 0, s.bellZ * 1.6); mul(R, at.flop * 9, R, H * 9, tmp, 0); }
    if (at.tail !== undefined) { this.child('tail', 'hips', -p.tail, p.tailSide + s.tailZ, 0); if (at.tail2 !== undefined) this.child('tail2', 'tail', -p.tail * 0.5, (p.tailSide + s.tailZ) * 0.9, 0); }

    for (let i = 0; i < legs.length; i++) this.legSolve(i, p);
    if (abs(this.spin) > 0.002) { const c = cos(this.spin), q = sin(this.spin); for (let b = 1; b < L.n; b++) { spinY(T, b * 3, c, q); for (let k = 0; k < 9; k += 3) spinY(R, b * 9 + k, c, q); } }
    // write skinning matrices: rotation about the bone's rest position
    const M = this.M; for (let b = 1; b < L.n; b++) { const o = b * 16, r = b * 9, x = rest[b * 3], y = rest[b * 3 + 1], z = rest[b * 3 + 2]; let sx = 1, sy = 1; if (b === loin || b === chest) { const e = s.breath + p.breath; sx = 1 + e * (b === loin ? 1 : 0.6); sy = 1 + e * 0.35; } M[o] = R[r] * sx; M[o + 1] = R[r + 1] * sx; M[o + 2] = R[r + 2] * sx; M[o + 4] = R[r + 3] * sy; M[o + 5] = R[r + 4] * sy; M[o + 6] = R[r + 5] * sy; M[o + 8] = R[r + 6]; M[o + 9] = R[r + 7]; M[o + 10] = R[r + 8]; M[o + 12] = T[b * 3] - (M[o] * x + M[o + 4] * y + M[o + 8] * z); M[o + 13] = T[b * 3 + 1] - (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z); M[o + 14] = T[b * 3 + 2] - (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z); M[o + 15] = 1; }
    this.skeleton.boneTexture.needsUpdate = true; this.fresh = false;
  }

  /** Neck angle that brings the mouth to height p.mouth, with the head at the angle the pose asks for. */
  reach(p) {
    const { at, rest, meta } = this.L, n1 = at.neck1 * 3, n2 = at.neck2 * 3, h = at.head * 3, c = at.chest, T = this.T, cp = p.pitch + this.slope - p.arch * 0.45; this.hang(at.neck1, c); const y0 = T[n1 + 1], ay = rest[n2 + 1] - rest[n1 + 1], az = rest[n2 + 2] - rest[n1 + 2], by = rest[h + 1] - rest[n2 + 1], bz = rest[h + 2] - rest[n2 + 2], my = meta.mouth[1] - rest[h + 1], mz = meta.mouth[2] - rest[h + 2], hd = p.head + cp * 0.27, head = my * cos(hd) - mz * sin(hd);
    const f = (N) => { const a = lerp(cp, N, 0.62); return y0 + ay * cos(a) - az * sin(a) + by * cos(N) - bz * sin(N) + head - p.mouth; }; let lo = -2.1, hi = 0.7; if (f(lo) > 0) return lo; if (f(hi) < 0) return hi; for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return (lo + hi) / 2;
  }

  /** Where leg i's lowest joint has to go: F3. Mixes the walking foot with the posed one. */
  goal(i, p) {
    const f = this.feet[i], l = f.l, o = LEG + i * PER, v = p.v, w = v[o], F = l.rest[l.rest.length - 1], x = lerp(f.mx, l.foot[0] + v[o + 1], w), y = lerp(f.my, l.foot[1] + v[o + 2] + f.floor, w), z = lerp(f.mz, l.foot[2] + v[o + 3], w), a = lerp(f.foot, v[o + 4], w), yaw = f.myaw * (1 - w), pz = a > 0 ? -l.toe : l.heel; const dx = F[0] - l.foot[0], dy = F[1] - l.foot[1], dz = F[2] - l.foot[2] - pz, c = cos(a), s = sin(a); this.footA = a; this.footYaw = yaw; this.flex = lerp(f.flex, v[o + 5], w);
    const Y = dy * c - dz * -s, Z = pz + dz * c + dy * -s, cy = cos(yaw), sy = sin(yaw); F3[0] = x + dx * cy + Z * sy; F3[1] = y + Y - 0.02 * l.span * f.load * (1 - w) * (l.kind === 'plant' ? 0 : 1); F3[2] = z + Z * cy - dx * sy;
  }
  /** Top joint of a leg in S3; the shoulder blade swings with the foot. */
  socket(l, F, blade) {
    const T = this.T, R = this.R, { at } = this.L; if (!l.up) { this.hang(l.ids[0], l.root); const t = l.ids[0] * 3; S3[0] = T[t]; S3[1] = T[t + 1]; S3[2] = T[t + 2]; return; }
    const b = l.ids[0], c = at.chest; this.hang(b, c); T[b * 3 + 1] += blade; const ahead = clamp((T[b * 3 + 2] - F[2] + (l.rest[l.rest.length - 1][2] - l.rest[0][2])) / this.L.legLen, -0.8, 0.9); euler(tmp, 0, ahead * 0.34, 0, 0); mul(R, b * 9, R, c * 9, tmp, 0); const q = l.blade, o = b * 9; S3[0] = T[b * 3] + R[o] * q[0] + R[o + 3] * q[1] + R[o + 6] * q[2]; S3[1] = T[b * 3 + 1] + R[o + 1] * q[0] + R[o + 4] * q[1] + R[o + 7] * q[2]; S3[2] = T[b * 3 + 2] + R[o + 2] * q[0] + R[o + 5] * q[1] + R[o + 8] * q[2];
  }
  legSolve(i, p) {
    const f = this.feet[i], l = f.l, R = this.R, T = this.T; this.goal(i, p); const fa = this.footA, yaw = this.footYaw, flex = this.flex; this.socket(l, F3, p.blade * (l.up ? 1 : 0) + (l.up && l.kind === 'fore' ? 0.012 * this.L.legLen * (f.load - 0.5) * this.moving : 0));
    let dx = F3[0] - S3[0], dy = F3[1] - S3[1], dz = F3[2] - S3[2]; let D = hypot(dx, dy, dz) || 1e-3; dx /= D; dy /= D; dz /= D;
    // near full stretch a millimetre moves the knee by centimetres: come up to it gently instead of snapping straight
    const near = l.full * 0.965, play = l.full * 0.0275; if (D > near) D = near + play * (1 - Math.exp((near - D) / play));
    // plane of the leg: contains the line to the foot, its normal stays close to the animal's sideways axis
    const c = cos(yaw * 0.6), s = sin(yaw * 0.6), rl = p.roll * 0.4; let nx = c, ny = rl, nz = -s; const k = nx * dx + ny * dy + nz * dz; nx -= k * dx; ny -= k * dy; nz -= k * dz; const nl = 1 / (hypot(nx, ny, nz) || 1); nx *= nl; ny *= nl; nz *= nl; const ex = ny * dz - nz * dy, ey = nz * dx - nx * dz, ez = nx * dy - ny * dx;
    // however much the gait wants to fold a joint, a leg that needs its length opens instead of hitting its end stop
    const len = l.len, a = len[0]; let u1, v1, u2 = 0, v2 = 0;
    if (l.kind === 'fore') {
      const b1 = len[1], b2 = len[2], need = max(0, D / 0.985 - a), fold = min(l.fold + flex, acosc((need * need - b1 * b1 - b2 * b2) / (2 * b1 * b2))), V = sqrt(b1 * b1 + b2 * b2 + 2 * b1 * b2 * cos(fold)); D = clamp(D, abs(a - V) + 1e-3, (a + V) * 0.9995); const al = acosc((a * a + D * D - V * V) / (2 * a * D)); u1 = a * cos(al); v1 = -a * sin(al); const t = atan2(-v1, D - u1) + atan2(b2 * sin(fold), b1 + b2 * cos(fold)); u2 = u1 + b1 * cos(t); v2 = v1 + b1 * sin(t);
    } else if (l.kind === 'hind') {
      const b = len[1], m = len[2], need = max(0, D / 0.985 - b), d = min(l.fold + flex, acosc((need * need - a * a - m * m) / (2 * a * m))), X = a + m * cos(d), Y = m * sin(d), V = hypot(X, Y); D = clamp(D, abs(V - b) + 1e-3, (V + b) * 0.9995); const th = acosc((V * V + D * D - b * b) / (2 * V * D)) - atan2(Y, X); u1 = a * cos(th); v1 = a * sin(th); u2 = D - m * cos(th + d); v2 = -m * sin(th + d);
    } else { const b = len[1]; D = clamp(D, abs(a - b) + 1e-3, (a + b) * 0.9995); const al = acosc((a * a + D * D - b * b) / (2 * a * D)); u1 = a * cos(al); v1 = l.bend * a * sin(al); }
    // joints back in model space, then a rotation for every bone between them
    const n = l.ids.length, up = l.up, put = (j, u, v, w) => { J3[j * 3] = S3[0] + dx * u + ex * v + nx * w; J3[j * 3 + 1] = S3[1] + dy * u + ey * v + ny * w; J3[j * 3 + 2] = S3[2] + dz * u + ez * v + nz * w; };
    put(up, 0, 0, 0); put(up + 1, u1, v1, l.off[1]); if (n - up > 3) put(up + 2, u2, v2, l.off[2]); put(n - 1, D, 0, 0);
    for (let j = up; j < n; j++) { const b = l.ids[j]; T[b * 3] = J3[j * 3]; T[b * 3 + 1] = J3[j * 3 + 1]; T[b * 3 + 2] = J3[j * 3 + 2]; if (j < n - 1) { basis(tmp, 0, J3[j * 3 + 3] - J3[j * 3], J3[j * 3 + 4] - J3[j * 3 + 1], J3[j * 3 + 5] - J3[j * 3 + 2], nx, ny, nz); mul(R, b * 9, tmp, 0, l.frames, j * 9); } else euler(R, b * 9, -fa + this.slope * (1 - p.v[LEG + i * PER]) * 0.9, yaw, 0); }
  }
  /** Model-space position of a point given in the rest pose, carried by a bone. */
  carry(out, bone, q) { const b = this.L.at[bone], r = this.L.rest, R = this.R, T = this.T, x = q[0] - r[b * 3], y = q[1] - r[b * 3 + 1], z = q[2] - r[b * 3 + 2], o = b * 9; return out.set(T[b * 3] + R[o] * x + R[o + 3] * y + R[o + 6] * z, T[b * 3 + 1] + R[o + 1] * x + R[o + 4] * y + R[o + 7] * z, T[b * 3 + 2] + R[o + 2] * x + R[o + 5] * y + R[o + 8] * z); }
  /** Copy a bone's transform to an Object3D that lives in the group. */
  pin(obj, bone) { const b = this.L.at[bone], R = this.R, o = b * 9; E.set(R[o], R[o + 3], R[o + 6], 0, R[o + 1], R[o + 4], R[o + 7], 0, R[o + 2], R[o + 5], R[o + 8], 0, 0, 0, 0, 1); obj.quaternion.setFromRotationMatrix(E); obj.position.set(this.T[b * 3], this.T[b * 3 + 1], this.T[b * 3 + 2]); }
}
const spinY = (A, o, c, s) => { const x = A[o], z = A[o + 2]; A[o] = x * c + z * s; A[o + 2] = z * c - x * s; };
const IDENT = new THREE.Matrix4(), E = new THREE.Matrix4();
const wrap01 = (x) => x - floor(x), wrapHalf = (x) => x - Math.round(x);
/** Rotation about a unit axis. */
function axis(R, o, x, y, z, a) { const c = cos(a), s = sin(a), t = 1 - c; R[o] = t * x * x + c; R[o + 1] = t * x * y + s * z; R[o + 2] = t * x * z - s * y; R[o + 3] = t * x * y - s * z; R[o + 4] = t * y * y + c; R[o + 5] = t * y * z + s * x; R[o + 6] = t * x * z + s * y; R[o + 7] = t * y * z - s * x; R[o + 8] = t * z * z + c; }
