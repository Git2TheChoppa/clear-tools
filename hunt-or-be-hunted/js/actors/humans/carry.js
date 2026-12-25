// Where guns and held things are, and how hands sit on them. Guns are posed first (against the chest, the shoulder or the eye) and the hands
// follow; small things are posed by the hand that holds them; big or two-handed ones hang in front of the face or chest and take the hands along.
import * as THREE from 'three';
import { BONE as B, BONES, CHIN, EARS, EYE } from './rig.js';
import { Pose, handQuat, handAxes } from './pose.js';

const V = THREE.Vector3, a1 = new V(), a2 = new V(), a3 = new V(), a4 = new V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), LEN = 0.078, DEEP = 0.026;
/** Rotation that points -Z along dir with +Y toward up. */
export function aimQuat(dir, up, out) { const z = a1.copy(dir).normalize().negate(), x = a2.crossVectors(up, z).normalize(), y = a3.crossVectors(z, x); m1.makeBasis(x, y, z); return out.setFromRotationMatrix(m1); }

/** muzzle point, sight height, distance eye to grip behind the sight, where the left hand holds, kick. */
export const GUNS = {
  rifle: { muzzle: [0, 0.047, -0.746], sight: 0.09, eye: 0.115, fore: [0, -0.014, -0.31], kick: 1, box: [0.03, 0.075, 0.54] }, shotgun: { muzzle: [0, 0.052, -0.803], sight: 0.078, eye: 0.13, fore: [0, 0.002, -0.4], kick: 2.1, box: [0.03, 0.07, 0.57] },
  scoped: { muzzle: [0, 0.047, -0.84], sight: 0.1, eye: 0.12, fore: [0, -0.018, -0.3], kick: 1.1, box: [0.03, 0.08, 0.58] }, crossbow: { muzzle: [0, 0.05, -0.635], sight: 0.092, eye: 0.1, fore: [0, -0.012, -0.27], kick: 0.35, box: [0.2, 0.06, 0.48] },
  dart: { muzzle: [0, 0.05, -0.742], sight: 0.09, eye: 0.115, fore: [0, -0.012, -0.2], kick: 0.4, box: [0.03, 0.075, 0.54] },
};
/** Ways to carry a gun: [bone it moves with, grip point, barrel direction, up, hands on it, level]. Points in rest-pose space, muzzle first.
 *  level = the gun turns with the bone but does not tip with it, for people who bend over. */
const CARRY = {
  ready: ['chest', [0.115, 1.11, -0.245], [-0.58, -0.44, -0.69], [-0.2, 0.9, -0.3], 'LR'],
  port: ['chest', [0.165, 1.1, -0.255], [-0.52, 0.7, -0.5], [-0.5, 0.35, 0.8], 'LR'],
  cradle: ['chest', [0.075, 1.13, -0.275], [-0.93, 0.3, -0.2], [0.25, 0.85, -0.35], 'LR'],
  shoulder: ['chest', [0.175, 1.36, -0.235], [0.05, 0.52, 0.85], [0, 0.85, -0.52], 'R'],
  sling: ['chest', [0.18, 1.14, 0.16], [0.04, 0.99, -0.15], [0.93, 0, 0.36], ''], // flat on the right half of the back
  beside: ['chest', [0.215, 1.12, 0.175], [-0.07, 0.99, 0.06], [0.45, 0.05, 0.89], ''], // slung next to a pack; a crossbow is too wide to lie flat
  lap: ['hips', [0.13, 1.03, -0.27], [-0.96, 0.1, -0.24], [0, 0.95, -0.3], 'LR'],
  rest: ['hips', [0.13, 1.03, -0.27], [-0.96, 0.1, -0.24], [0, 0.95, -0.3], ''],
  up: ['chest', [0.2, 1.5, -0.32], [-0.3, 0.92, -0.2], [0, 0.2, 1], 'LR'],
  shake: ['chest', [0.25, 1.46, -0.28], [-0.25, 0.95, 0.1], [0, -0.1, 1], 'R'],
  low: ['chest', [0.16, 0.985, -0.25], [-0.2, -0.36, -0.91], [0, 0.9, -0.4], 'LR', true],
  down: ['chest', [0.12, 1.02, -0.36], [-0.05, -0.99, -0.12], [0, -0.12, 0.99], 'LR'],
  bolt: ['chest', [0.15, 1.17, -0.235], [-0.42, 0.13, -0.9], [-0.18, 0.96, 0.1], 'LR'],
  ground: ['', [0.4, 0.05, -0.05], [-0.12, 0.02, -1], [1, 0.08, 0], ''],
};
export const holds = (mode, s) => (mode === 'aim' ? true : mode === 'hand' ? s === 'R' : (CARRY[mode]?.[4] || '').includes(s));
const dir = new V(), up = new V();
/** Gun transform for a carrying mode, in person space. */
export function carryGun(P, mode, a, p, q) {
  const fat = P.fat, slung = mode === 'sling', [bone, g, d, u, , level] = CARRY[slung && (a.pack || a.gun === 'crossbow') ? 'beside' : mode] || CARRY.ready;
  const out = slung ? (a.pack ? 0.02 : 0.06 * fat) : bone && g[1] < 1.3 && g[2] < 0 ? -0.1 * fat : 0, slack = slung ? (a.pack ? 0.06 : 0) + 0.02 * fat : 0;
  if (!bone) { p.set(g[0] + 0.12 * fat, g[1], g[2]); aimQuat(dir.set(...d), up.set(...u), q); return; }
  const i = B[bone]; if (level) { a4.set(0, 0, -1).applyQuaternion(P.q[i]); q1.setFromAxisAngle(a1.set(0, 1, 0), Math.atan2(-a4.x, -a4.z)); const r = BONES[i].pos; p.set(g[0] - r[0], g[1] - r[1], g[2] + out - r[2]).applyQuaternion(q1).add(P.p[i]); aimQuat(dir.set(d[0], d[1], d[2]).applyQuaternion(q1), up.set(u[0], u[1], u[2]).applyQuaternion(q1), q); return; }
  P.carry(i, g[0] + slack, g[1], g[2] + out, p); dir.set(d[0], d[1], d[2]).applyQuaternion(P.q[i]); up.set(u[0], u[1], u[2]).applyQuaternion(P.q[i]);
  if (slung) { // the strap holds the barrel to the shoulder, the stock falls against the small of the back when he bends over
    p.addScaledVector(dir, 0.28); P.carry(B.hips, g[0] + slack - d[0] * 0.14, g[1] - d[1] * 0.14, g[2] + out - d[2] * 0.14, a4); a4.subVectors(p, a4).normalize(); dir.lerp(a4, 0.6).normalize(); p.addScaledVector(dir, -0.28);
  }
  aimQuat(dir, up, q);
}
/** Gun at the shoulder with the right eye behind the sight. yaw and pitch relative to the person; roll and push for sway and recoil. */
export function aimGun(P, gun, yaw, pitch, roll, back, rise, p, q) {
  const g = GUNS[gun]; Pose.euler(-pitch - rise, yaw, roll, q); const eye = P.carry(B.head, EYE[0], CHIN + EYE[1], EARS + EYE[2], p); a4.set(0, g.sight, g.eye - back).applyQuaternion(q); eye.sub(a4);
}

/** Put a hand on a thing: contact point, finger direction and palm direction in the thing's own space. */
function grip(P, s, p, q, c, al, pa, pole, goal) { const A = a1.set(...al).applyQuaternion(q).normalize(), M = a2.set(...pa).applyQuaternion(q); M.addScaledVector(A, -M.dot(A)).normalize(); goal.p.set(...c).applyQuaternion(q).add(p).addScaledVector(A, -LEN).addScaledVector(M, -DEEP); handQuat(s, a3.copy(A), a4.copy(M), goal.q); goal.pole.set(...pole).applyQuaternion(P.q[B.chest]); return goal; }
const GUN_R = [[0.002, -0.014, -0.012], [-0.42, -0.3, -0.86], [-0.88, -0.02, 0.44]], GUN_L = [[0.55, 0.12, -0.83], [-0.12, 0.98, 0.1]];
/** Hands on a gun. slide moves the left hand along with the pump. */
export function gunHand(P, s, gun, p, q, mode, slide, goal) {
  if (s === 'R') return grip(P, s, p, q, GUN_R[0], GUN_R[1], GUN_R[2], mode === 'aim' ? [0.75, -0.62, 0.2] : mode === 'shoulder' ? [0.35, -0.9, -0.25] : [0.7, -0.6, 0.4], goal);
  const f = GUNS[gun].fore; tc[0] = f[0]; tc[1] = f[1]; tc[2] = f[2] + slide; return grip(P, s, p, q, tc, GUN_L[0], GUN_L[1], mode === 'aim' ? [-0.25, -0.95, 0.05] : [-0.7, -0.65, 0.3], goal);
}
const tc = [0, 0, 0];

/** Small things in a fist: centre [along the fingers, out of the palm, toward the thumb] from the wrist, then the item's y and z axes in the same terms. */
const FIST = {
  sandwich: [[0.128, 0.026, 0.012], [0.707, 0, 0.707], [0, -1, 0]], beer: [[0.082, 0.046, 0], [0, 0, 1], [0, -1, 0]], mug: [[0.075, 0.088, 0], [0, 0, 1], [-1, 0, 0]], thermos: [[0.082, 0.054, 0.0], [0, 0, 1], [0, -1, 0]], phone: [[0.098, 0.033, 0.006], [0.96, 0, 0.28], [0, 1, 0]],
  selfie: [[0.078, 0.032, 0], [-0.62, 0, 0.78], [-0.78, 0, -0.62]], rod: [[0.078, 0.03, 0], [-0.62, 0, 0.78], [-0.78, 0, -0.62]], mallow: [[0.078, 0.028, 0], [-0.62, 0, 0.78], [-0.78, 0, -0.62]], spatula: [[0.078, 0.028, 0], [-0.62, 0, 0.78], [-0.78, 0, -0.62]], fish: [[0.082, 0.035, 0.02], [0.5, 0, 0.86], [-0.86, 0, 0.5]],
  horn: [[0.082, 0.05, 0.05], [-0.62, 0, 0.78], [-0.78, 0, -0.62]], binoculars: [[0.08, 0.06, 0], [1, 0, 0], [0, 0, -1]], map: [[0.12, 0.02, 0], [0.96, 0, 0.28], [0, 1, 0]], tablet: [[0.12, 0.03, 0], [0.96, 0, 0.28], [0, 1, 0]], megaphone: [[0.075, 0.03, 0.08], [0, 0, 1], [-1, 0, 0]],
};
const ex = new V(), ey = new V(), ez = new V();
export function fistItem(s, kind, goal, p, q) { const f = FIST[kind] || FIST.beer, [c, y, z] = f; handAxes(s, goal.q, a1, a2, a3); const mix = (v, o) => o.set(0, 0, 0).addScaledVector(a1, v[0]).addScaledVector(a2, v[1]).addScaledVector(a3, v[2]); mix(c, p).add(goal.p); mix(y, ey); mix(z, ez); ex.crossVectors(ey, ez).normalize(); ey.crossVectors(ez, ex); m1.makeBasis(ex, ey, ez); q.setFromRotationMatrix(m1); }

/** Things held up in front: bone, origin, forward (-Z), up, then the grips [contact, fingers, palm] for right and left (null = not held by that hand). */
const MOUTH = [0, CHIN + 0.052, EARS - 0.102];
const FRONT = {
  horn: ['head', [0, MOUTH[1] + 0.018, MOUTH[2] - 0.176], [0, 0.1, -1], [0, 1, 0], [[0.0, -0.026, 0.03], [-0.72, 0.42, -0.55], [0.1, 0.95, 0.25]], null],
  megaphone: ['head', [0, MOUTH[1] + 0.005, MOUTH[2] - 0.146], [0, 0.05, -1], [0, 1, 0], [[0, -0.075, 0.038], [-0.25, 0.25, -0.93], [-0.93, 0, 0.25]], null],
  binoculars: ['head', [0, CHIN + 0.119, EARS - 0.166], [0, -0.03, -1], [0, 1, 0], [[0.061, 0.004, -0.012], [-0.3, 0.72, -0.62], [-0.93, -0.3, 0.1]], [[-0.061, 0.004, -0.012], [0.3, 0.72, -0.62], [0.93, -0.3, 0.1]]],
  map: ['chest', [0, 1.265, -0.44], [0, -0.52, -0.85], [0, -0.85, 0.52], [[0.262, 0.05, 0.018], [-0.92, -0.35, -0.12], [0.1, 0.1, 1]], [[-0.262, 0.05, 0.018], [0.92, -0.35, -0.12], [-0.1, 0.1, 1]]],
  tablet: ['chest', [-0.03, 1.2, -0.36], [0, -0.72, -0.69], [0, 0.69, -0.72], null, [[-0.115, -0.02, -0.004], [0.9, 0.3, -0.2], [0, 0, 1]]],
};
export const inFront = (kind) => !!FRONT[kind];
export function frontItem(P, kind, o, p, q) { const [bone, at, f, u] = FRONT[kind], i = B[bone], fat = bone === 'chest' ? 0.12 * P.fat : 0; P.carry(i, at[0] + o.x, at[1] + o.y, at[2] + o.z - fat, p); aimQuat(dir.set(f[0], f[1], f[2]).applyQuaternion(P.q[i]), up.set(u[0], u[1], u[2]).applyQuaternion(P.q[i]), q); if (o.turn) q.multiply(q1.setFromAxisAngle(a1.set(0, 0, 1), o.turn)); }
export function frontHand(P, s, kind, p, q, goal) { const g = FRONT[kind][s === 'R' ? 4 : 5]; if (!g) return false; grip(P, s, p, q, g[0], g[1], g[2], [s === 'R' ? 0.75 : -0.75, -0.65, 0.15], goal); return true; }

/** Half sizes for loose things. */
export const LOOSE = { sandwich: [0.05, 0.05, 0.022], beer: [0.03, 0.055, 0.03], mug: [0.04, 0.04, 0.04], phone: [0.035, 0.075, 0.012], selfie: [0.04, 0.08, 0.36], thermos: [0.04, 0.12, 0.04] };
/** Hand target for one of the spots in spots.js. */
export function spotHand(P, s, o, goal) {
  const i = o.bone[s], k = s === 'L' ? -1 : 1, A = a1.set(k * o.a[0], o.a[1], o.a[2]).normalize(), M = a2.set(k * o.m[0], o.m[1], o.m[2]); M.addScaledVector(A, -M.dot(A)).normalize(); goal.p.set(k * o.c[0], o.c[1], o.c[2] - o.f * P.fat).addScaledVector(A, -LEN).addScaledVector(M, -DEEP);
  if (i >= 0) { P.carry(i, goal.p.x, goal.p.y, goal.p.z, goal.p); A.applyQuaternion(P.q[i]); M.applyQuaternion(P.q[i]); } handQuat(s, a3.copy(A), a4.copy(M), goal.q); goal.pole.set(k * o.e[0], o.e[1], o.e[2]).applyQuaternion(P.q[B.chest]); return goal;
}
/** The other way round: where the gun is when only the right hand decides. */
const G0 = { p: new V(), q: new THREE.Quaternion() }; let ready = false;
export function gunInHand(P, goal, p, q) { if (!ready) { grip(P, 'R', a4.set(0, 0, 0).clone(), new THREE.Quaternion(), GUN_R[0], GUN_R[1], GUN_R[2], [0, 0, 1], { p: G0.p, q: G0.q, pole: new V() }); G0.q.invert(); ready = true; } q.copy(goal.q).multiply(G0.q); p.copy(G0.p).applyQuaternion(q).negate().add(goal.p); }
