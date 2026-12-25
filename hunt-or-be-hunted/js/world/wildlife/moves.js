// How small animals carry themselves: wings that fold, flap and lag, heads that snap from one thing to the next, four legs in the right order.
// Nothing in here decides anything. Bone signs: +x lifts whatever points forward and swings a hanging leg forward, +y turns left, +z lifts the right side.
import { TAU, clamp, lerp, damp, smooth, wrapPi, dampAngle } from '../../core/math.js';

const { sin, cos, max, min, abs, hypot, atan2 } = Math;

/** hz wing beats, amp their size, up resting dihedral, level = turn that makes an upright body horizontal, legs = how far they swing back, glide = share of time spent not bothering. */
const WINGS = {
  loon: { hz: 5, amp: 0.6, up: 0.03, level: 0, legs: 0, glide: 0, bob: 0.02 }, duck: { hz: 8, amp: 0.78, up: 0.08, level: -0.04, legs: -1.2, glide: 0.12, bob: 0.02 },
  goose: { hz: 3.5, amp: 0.62, up: 0.06, level: 0, legs: 0, glide: 0, bob: 0.045 }, raven: { hz: 3.9, amp: 0.78, up: 0.1, level: -0.42, legs: -1.2, glide: 0.62, bob: 0.03 },
  jay: { hz: 9.5, amp: 0.95, up: 0.12, level: -0.5, legs: -1.3, glide: 0.45, bob: 0.008 }, owl: { hz: 2.7, amp: 0.66, up: 0.1, level: -1.25, legs: -0.9, glide: 0.6, bob: 0.05 },
};

/** Adds what a bird remembers about its own body to a puppet. */
export function feathered(a, rng) {
  a.wing = WINGS[a.kind.name];
  return Object.assign(a, { rng, air: 0, spread: 0, beat: 1, phase: rng.range(0, 6), rest: 0, v: 0, vy: 0, turning: 0, flare: 0, lean: 0, hy: 0, hp: 0, hr: 0, lookY: 0, lookP: 0, lookR: 0, glance: 0, puff: 0, trip: null });
}
/** Look somewhere else now and then. eye = {x,z} it keeps coming back to, or null. */
export function glance(a, dt, eye, keen = 0.5, wide = 1.5) {
  if ((a.glance -= dt) > 0) return; const R = a.rng; a.glance = R.range(0.25, 1.6);
  if (eye && R.chance(keen)) { a.lookY = clamp(wrapPi(atan2(a.x - eye.x, a.z - eye.z) - a.yaw), -2, 2); a.lookP = R.range(-0.1, 0.15); a.lookR = R.chance(0.4) ? R.range(-0.5, 0.5) : 0; }
  else { a.lookY = R.range(-wide, wide); a.lookP = R.range(-0.35, 0.3); a.lookR = R.chance(0.25) ? R.range(-0.4, 0.4) : 0; }
}

/** Bends every bone of a bird for this frame. spread 0..1 is how far the wings should be open. */
export function poseBird(a, dt) {
  const w = a.wing, b = a.kind.b; a.air = damp(a.air, a.spread, a.spread > a.air ? 14 : 8, dt); const out = smooth(0, 0.7, a.air), A = w.amp * a.beat * out * (1 + 0.35 * a.flare); a.phase += dt * w.hz * TAU * (0.35 + 0.65 * min(1, a.beat + 0.2)) * (1 + 0.25 * a.flare);
  const sn = sin(a.phase), cs = cos(a.phase), lift = lerp(-0.25, w.up, out) + A * sn + 0.12 * a.flare, twist = 0.3 * A * cs + 0.45 * a.flare, sweep = lerp(-1.2, -0.05 + 0.18 * a.flare, out), tip = -0.55 * A * cs - 0.06 * out, fold = lerp(-1.7, -0.1, out) - 0.75 * A * max(0, cs), size = a.air < 0.02 ? 0 : lerp(0.3, 1, out);
  a.scl[b.armL] = a.scl[b.armR] = size; a.turn(b.armR, twist, sweep, lift); a.turn(b.armL, twist, -sweep, -lift); a.turn(b.handR, 0, fold, tip); a.turn(b.handL, 0, -fold, -tip);
  const k = 1 - Math.exp(-20 * dt); a.hy += (a.lookY * (1 - 0.6 * out) - a.hy) * k; a.hp += (a.lookP - a.hp) * k; a.hr += (a.lookR * (1 - out) - a.hr) * k;
  const level = w.level * out, body = level + a.lean, neck = b.neck2 ?? b.neck; a.turn(b.body, body, 0, 0); a.move(b.body, 0, -A * sn * w.bob, 0);
  if (neck !== undefined) { const h = a.hy * (b.neck2 ? 0.3 : 0.38); a.turn(b.neck, -body * 0.4 - (a.crane || 0), h, 0); if (b.neck2) a.turn(b.neck2, (a.crane || 0) * 0.4, h, 0); a.turn(b.head, -body * 0.6 + a.hp + (a.crane || 0) * 0.6, a.hy - h * (b.neck2 ? 2 : 1), a.hr); } else a.turn(b.head, -body + a.hp, a.hy, a.hr);
  a.turn(b.tail, 0.5 * a.flare - 0.1 * out + (a.flick || 0), 0, -a.roll * 0.3);
  if (b.legL) { const l = w.legs * out * (1 - 0.8 * a.flare) - body * (1 - out), f = 0.5 * out; a.turn(b.legL, l + (a.stepL || 0), 0, 0); a.turn(b.legR, l + (a.stepR || 0), 0, 0); if (b.footL) { a.turn(b.footL, f, 0, 0); a.turn(b.footR, f, 0, 0); } }
}

/** Fly toward a point. Flaps when it has to and glides when it can. Returns the flat distance left. */
export function fly(a, dt, x, y, z, speed, { turn = 1.6, climb = 3.5, sink = 4 } = {}) {
  const dx = x - a.x, dz = z - a.z, want = clamp(wrapPi(atan2(-dx, -dz) - a.yaw) * 2, -turn, turn); a.turning = damp(a.turning, want, 3.5, dt); a.yaw += a.turning * dt; a.v = damp(a.v, speed, 1.4, dt); a.vy = damp(a.vy, clamp((y - a.y) * 0.8, -sink, climb), 2.2, dt);
  a.x -= sin(a.yaw) * a.v * dt; a.z -= cos(a.yaw) * a.v * dt; a.y += a.vy * dt; a.roll = damp(a.roll, clamp(a.turning * a.v * 0.075, -1.1, 1.1), 4, dt); a.pitch = damp(a.pitch, atan2(a.vy, max(5, a.v)) * 0.8, 4, dt); a.spread = 1; a.flare = damp(a.flare, 0, 4, dt); a.lookY = clamp(a.turning, -0.6, 0.6); a.lookP = 0;
  const toil = a.vy > 0.9 || a.v < speed * 0.8; if ((a.rest -= dt) < 0) { a.gliding = !toil && a.rng.chance(a.wing.glide); a.rest = a.gliding ? a.rng.range(0.6, 2.4) : a.rng.range(0.7, 1.6); } a.beat = damp(a.beat, toil ? 1 : a.gliding ? 0 : 0.72, 5, dt); return hypot(dx, dz);
}

/** Start a short flight that ends exactly at a perch: to = {x,y,z,yaw}. kick = how hard it jumps off. */
export function takeTrip(a, to, { speed = 6, lift = 1, kick = 2.5 } = {}) {
  const dx = to.x - a.x, dy = to.y - a.y, dz = to.z - a.z, d = hypot(dx, dy, dz) || 0.01, air = a.air > 0.5, T = max(0.45, (d * 1.25) / speed), s = 1.25;
  const v0 = air ? [-sin(a.yaw) * a.v, a.vy, -cos(a.yaw) * a.v] : [(dx / d) * kick, kick * 1.1 * lift, (dz / d) * kick]; a.trip = { t: 0, T, p: [a.x, a.y, a.z], q: [to.x, to.y, to.z], u: v0.map((v) => v * T), w: [(dx / T) * 0.35 * s, max(-1.4, (dy / T) * 0.4 - 0.5) * T * 0.35, (dz / T) * 0.35 * s].map((v, i) => (i === 1 ? v : v * T)), yaw: to.yaw, lift: lift * min(3, d * 0.16) };
}
/** Follow it. True on touchdown. */
export function ride(a, dt) {
  const r = a.trip; r.t = min(1, r.t + dt / r.T); const t = r.t, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2, x0 = a.x, y0 = a.y, z0 = a.z, at = (i) => h0 * r.p[i] + h1 * r.u[i] + h2 * r.q[i] + h3 * r.w[i];
  a.x = at(0); a.y = at(1) + sin(t * Math.PI) * r.lift * (1 - t * 0.5); a.z = at(2); const i = dt > 0 ? 1 / dt : 0, vx = (a.x - x0) * i, vz = (a.z - z0) * i, v = hypot(vx, vz); a.v = v; a.vy = (a.y - y0) * i;
  const brake = smooth(0.68, 0.94, t), heading = v > 0.6 ? atan2(-vx, -vz) : a.yaw, y1 = a.yaw; a.yaw = dampAngle(a.yaw, r.yaw !== undefined && t > 0.82 ? r.yaw : heading, 9, dt); a.roll = damp(a.roll, clamp(wrapPi(a.yaw - y1) * i * 0.35, -0.9, 0.9) * (1 - brake), 7, dt); a.pitch = damp(a.pitch, clamp(atan2(a.vy, max(3, v)) * 0.8, -0.7, 0.8) * (1 - brake) + brake * 0.35, 8, dt);
  a.flare = damp(a.flare, brake, 12, dt); a.spread = t < 0.985 ? 1 : 0; a.lookY = a.lookR = 0; a.lookP = -0.2 * brake; const mid = t > 0.25 && t < 0.7 && a.vy < 0.8; if ((a.rest -= dt) < 0) { a.gliding = mid && a.rng.chance(a.wing.glide); a.rest = a.rng.range(0.25, 0.6); } a.beat = damp(a.beat, a.gliding && mid ? 0 : 1, 9, dt);
  if (t < 1) return false; Object.assign(a, { trip: null, spread: 0, v: 0, vy: 0, x: r.q[0], y: r.q[1], z: r.q[2] }); if (r.yaw !== undefined) a.yaw = r.yaw; return true;
}
/** Folded up again: everything the air did to it wears off. */
export function settle(a, dt) { a.spread = 0; a.beat = damp(a.beat, 0.6, 6, dt); a.flare = damp(a.flare, 0, 7, dt); a.pitch = damp(a.pitch, 0, 7, dt); a.roll = damp(a.roll, 0, 7, dt); }

/**
 * Four legs. mode 'trot' moves them in diagonal pairs, 'bound' both hind feet then both front feet. a.go is 0..1 how big the strides are, a.phase runs
 * on by itself. crouch flattens it, up raises it onto its haunches. Extra look angles as for birds.
 */
export function poseBeast(a, dt, { mode = 'trot', stride = 1, crouch = 0, up = 0, ears = 0, tail = 0, curl = 0, sway = 0, splay = 0 } = {}) {
  const b = a.kind.b, go = a.go, ph = a.phase, size = a.kind.size, k = 1 - Math.exp(-18 * dt); a.hy += (a.lookY - a.hy) * k; a.hp += (a.lookP - a.hp) * k; const bound = mode === 'bound', A = (bound ? 0.95 : 0.55) * stride * go, flex = bound ? sin(ph + 0.5) * 0.5 * go : 0;
  const leg = (hip, knee, foot, p, back) => { const o = hip === b.femL || hip === b.humL ? -splay : splay, s = sin(p) * A, l = max(0, cos(p)) * go; if (back) { a.turn(hip, s * 1.05 + 0.25 * l + crouch * 0.45 - flex * 0.5 - up, 0, o); a.turn(knee, -s * 0.35 - 0.75 * l - crouch * 0.8, 0, 0); a.turn(foot, 0.55 * l - s * 0.4 + crouch * 0.4, 0, 0); } else { a.turn(hip, s + 0.2 * l - crouch * 0.6 + flex * 0.4 - up * 0.35, 0, o); a.turn(knee, -1.1 * l + min(0, s) * 0.3 + crouch * 0.9 - up * 0.9, 0, 0); } };
  if (bound) { leg(b.femL, b.tibL, b.metL, ph, true); leg(b.femR, b.tibR, b.metR, ph + 0.25, true); leg(b.humL, b.radL, 0, ph + 2.7, false); leg(b.humR, b.radR, 0, ph + 3.1, false); } else { leg(b.femL, b.tibL, b.metL, ph, true); leg(b.femR, b.tibR, b.metR, ph + Math.PI, true); leg(b.humL, b.radL, 0, ph + Math.PI, false); leg(b.humR, b.radR, 0, ph, false); }
  const hop = bound ? max(0, sin(ph - 1.1)) * 0.16 * size * go : abs(sin(ph)) * 0.018 * size * go; a.move(b.hips, 0, hop - crouch * 0.085 * size, 0); a.turn(b.hips, up - flex * 0.55, sway, 0); a.turn(b.chest, flex + crouch * 0.08, -sway * 1.4, 0);
  const h = a.hy * 0.45; a.turn(b.neck, -up * 0.35 - crouch * 0.35 - flex * 0.3 + a.hp * 0.4, h, 0); a.turn(b.head, -up * 0.55 + crouch * 0.3 - flex * 0.2 + a.hp * 0.6, a.hy - h, a.hr || 0); if (b.earL !== undefined) { a.turn(b.earL, ears, 0, 0.1 - ears * 0.05); a.turn(b.earR, ears, 0, -0.1 + ears * 0.05); }
  const w = sin(ph * (bound ? 1 : 0.5)) * 0.14 * go; a.turn(b.tail, -tail - up, w + sway, 0); if (b.tail2 !== undefined) { a.turn(b.tail2, -curl, w * 1.3, 0); a.turn(b.tail3, -curl, w * 1.3, 0); }
}
/** What four-legged puppets remember. */
export const furred = (a, rng) => Object.assign(a, { rng, go: 0, phase: rng.range(0, 6), v: 0, hy: 0, hp: 0, hr: 0, lookY: 0, lookP: 0, lookR: 0, glance: 0 });
