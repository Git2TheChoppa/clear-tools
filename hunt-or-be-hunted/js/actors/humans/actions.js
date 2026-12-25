// What people do. An action fills in body channels (pose.js), says where the hands go (spots.js, carry.js) and who drives the legs. It only
// describes the pose for its own moment t; handing over between actions, walking, looking about, breathing and injuries are added in animator.js.
import { clamp, lerp, smooth } from '../../core/math.js';
import { BONE } from './rig.js';
import { SPOTS as S, hug, hugging, leaning } from './spots.js';
import { express, chew, hump } from './face.js';

const { sin, cos, floor, abs, exp, PI } = Math, TAU = PI * 2;
const ARM = { L: ['aLE', 'aLA', 'aLT', 'aLB', 'aLR', 'aLP', 'aLD'], R: ['aRE', 'aRA', 'aRT', 'aRB', 'aRR', 'aRP', 'aRD'] }, FING = { L: ['thL', 'ixL', 'fgL'], R: ['thR', 'ixR', 'fgR'] };
/** Arm by angles: lift, direction (0 forward, + outward), twist, elbow, forearm roll, wrist. See Pose.armGoal. */
const arm = (c, s, ...v) => { const k = ARM[s]; for (let i = 0; i < 7; i++) c[k[i]] = v[i] ?? 0; };
const curl = (c, s, th, ix, fg) => { const k = FING[s]; c[k[0]] = th; c[k[1]] = ix; c[k[2]] = fg; };
const fist = (c, s) => curl(c, s, 0.85, 1.25, 1.3), flat = (c, s) => curl(c, s, 0.1, 0.06, 0.08), point = (c, s) => curl(c, s, 0.75, 0.0, 1.3), thumb = (c, s) => curl(c, s, -0.45, 1.3, 1.35);
/** Send a hand to a spot, or k of the way from one spot to another. null = wherever the arm or the gun has it. */
const to = (hand, a, b = null, k = 0) => { hand.a = a; hand.b = b; hand.k = k; };
const other = (s) => (s === 'L' ? 'R' : 'L');
/** Small fast shiver, about -1..1. */
const shiver = (t, n = 0) => sin(t * 47 + n) * 0.6 + sin(t * 71 + n * 3) * 0.4;
const hash = (n) => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - floor(v); };
/** Weight on one leg: s = -1 left .. 1 right. */
function stance(c, s) { c.hx += 0.032 * s; c.hRoll += 0.055 * s; c.spR -= 0.06 * s; c.chR -= 0.02 * s; c.hdR += 0.03 * s; c.hYaw -= 0.05 * s; c.hy -= 0.008 * abs(s); if (s > 0) { c.fLz -= 0.05 * s; c.fLYaw += 0.16 * s; c.fLK += 0.12 * s; } else { c.fRz += 0.05 * s; c.fRYaw -= 0.16 * s; c.fRK -= 0.12 * s; } }
/** Bend at the hips and waist, face kept up by `face` of it. */
function lean(c, a, face = 0.8) { c.hPitch += a * 0.42; c.spP += a * 0.34; c.chP += a * 0.24; c.neP -= a * face * 0.5; c.hdP -= a * face * 0.5; c.hz += 0.16 * a; }
/** Knees. */
const crouch = (c, d) => { c.hy -= d; };
/** Hands-free: whatever gun there is goes on the shoulder. */
const sling = (x) => { if (x.gun) x.h.gun = x.sit ? 'rest' : 'sling'; };
/** How this person carries a gun when nothing is going on. */
function carry(x) { if (x.mood > 0.2) return x.v > 2.6 ? 'port' : 'ready'; if (x.gun === 'crossbow') return x.seed < 0.5 ? 'cradle' : 'low'; const n = floor(x.seed * 97) % 5; return n === 0 ? 'cradle' : n === 1 ? 'shoulder' : n === 2 ? 'sling' : n === 3 ? 'cradle' : 'shoulder'; }

// ---------- small business while standing about: (x, seconds into it, free hand) ----------
const BUSINESS = [
  (x, u, s) => { const k = hump(u, 0.8, 1.3, 3.2, 3.7); if (k > 0.02) { to(x.h[s], S.scratch, S.crown, 0.22 + 0.2 * sin(u * 19)); curl(x.c, s, 0.3, 0.75, 0.75); } x.c.hdR += (s === 'L' ? -0.14 : 0.14) * k; x.c.hdP += 0.1 * k; express(x.c, 'puzzled', 0.6 * k); },
  (x, u) => { const k = hump(u, 0.8, 1.3, 3, 3.5); if (k > 0.02) { to(x.h.L, S.watch); fist(x.c, 'L'); } x.c.neP += 0.2 * k; x.c.hdP += 0.36 * k; x.c.hdY += 0.05 * k; x.c.eyeP += 0.3 * k; x.c.lookK *= 1 - k; const z = hump(u, 3.4, 3.9, 4.2, 5); x.c.shL += 0.3 * z; x.c.shR += 0.3 * z; x.c.puff += 0.6 * z; x.c.pout += 0.5 * z; },
  (x, u, s) => { const k = hump(u, 0.6, 1.2, 3.4, 4); if (k > 0.02) { to(x.h[s], S.nape); curl(x.c, s, 0.4, 0.5 + 0.2 * sin(u * 7), 0.55 + 0.2 * sin(u * 7)); } x.c.neP += 0.25 * k; x.c.hdR += (s === 'L' ? -0.2 : 0.2) * k * sin(u * 1.6); express(x.c, 'relief', 0.5 * k); },
  (x, u) => { const k = hump(u, 0.6, 1.7, 2.6, 3.4); if (x.gun && x.h.gun !== 'sling') return lookAbout(x, u); arm(x.c, 'L', lerp(0.07, 2.55, k), 1.3, lerp(0.35, 0.9, k), lerp(0.24, 1.0, k)); arm(x.c, 'R', lerp(0.07, 2.4, k), 1.2, lerp(0.35, 1.2, k), lerp(0.24, 1.4, k)); if (k > 0.3) { fist(x.c, 'L'); fist(x.c, 'R'); } x.c.spP -= 0.16 * k; x.c.chP -= 0.16 * k; x.c.neP -= 0.14 * k; x.c.shL += 0.3 * k; x.c.shR += 0.3 * k; x.c.hy += 0.02 * k; x.c.jaw += 0.75 * k; x.c.lidU *= 1 - 0.95 * k; x.c.lookK *= 1 - k; },
  (x, u) => lookAbout(x, u),
  (x, u, s) => { const k = hump(u, 0.6, 1.1, 6, 6.6); if (k > 0.02) { to(x.h[s], S.hip); curl(x.c, s, 0.1, 0.5, 0.55); } x.c.chP -= 0.05 * k; lookAbout(x, u); },
  (x, u, s) => { const k = hump(u, 0.8, 1.2, 2.6, 3.1); if (k > 0.02) { to(x.h[s], S.belly); flat(x.c, s); } x.c.hz -= 0.03 * k; x.c.spP -= 0.07 * k; const p = hump(u, 1.4, 1.5, 1.55, 1.7) + hump(u, 1.8, 1.9, 1.95, 2.1); x.c.puff += 0.7 * p; express(x.c, 'content', 0.7 * k); },
  (x, u, s) => { const k = hump(u, 0.9, 1.2, 1.7, 2.1); if (k > 0.02) { to(x.h[s], S.wipe); fist(x.c, s); } x.c.hdY += (s === 'L' ? -0.25 : 0.25) * k * sin(u * 9); x.c.hdP += 0.1 * k; express(x.c, 'squint', 0.6 * k); },
];
function lookAbout(x, u) { const k = hump(u, 0.4, 1.2, 5.5, 6.5), y = sin(u * 1.05) * 0.75; x.c.neY += y * 0.45 * k; x.c.hdY += y * 0.55 * k; x.c.eyeY += y * 0.3 * k; }

// ---------- getting onto the ground and off it ----------
/** Sitting. The legs belong to the seat, the rest stays with whatever the upper body is doing. */
export function sit(x) {
  const { c, h, seed } = x; h.legs = 'own'; h.gait = ''; c.hx = c.hYaw = c.hRoll = 0; const w = 0.02 * sin(x.clock * 0.6);
  if (x.sit === 'seat') { c.hy = -0.35; c.hz = 0.17; c.hPitch = -0.06; c.spP += 0.12; c.fLx = c.fRx = 0.06; c.fLz = -0.2; c.fRz = -0.28; c.fLK = c.fRK = 0.28; c.fLYaw = c.fRYaw = 0.25; c.fLP = 0; c.fRP = 0; }
  else { const leg = seed > 0.5; c.hy = -0.868; c.hz = 0.1; c.hPitch = -0.34; c.spP += 0.3 + w; c.chP += 0.14; c.neP -= 0.06; c.fLx = 0.07; c.fRx = leg ? -0.02 : 0.08; c.fLz = -0.56; c.fRz = leg ? -0.72 : -0.5; c.fLK = 0.32; c.fRK = leg ? 0.1 : 0.4; c.fLYaw = c.fRYaw = 0.2; c.fLP = -0.12; c.fRP = leg ? -0.3 : 0; }
  c.fLy = c.fRy = 0; if (x.lounge > 0) { // at home: slumped on the sofa, ankles crossed on the coffee table
    const k = x.lounge, m = (n, v) => { c[n] = lerp(c[n], v, k); }; m('hy', -0.85); m('hz', -0.05); m('hPitch', -0.56); m('fLz', -0.89); m('fRz', -0.9); m('fLx', -0.03); m('fRx', -0.1); m('fRy', 0.075); m('fLK', 0.1); m('fRK', 0.05); m('fLP', -0.95); m('fRP', -1.05); m('fLYaw', 0.3); m('fRYaw', 0.25); c.spP += 0.16 * k; c.neP += 0.1 * k;
  }
  if (x.settling < 1) { const k = 1 - smooth(0, 1, x.settling); c.hPitch += 0.5 * k; c.spP += 0.25 * k; }
}
/** Flat on the back (roll 0) or the belly, as a base for things that end up there. */
function lying(x, face) { const { c, h } = x; h.legs = 'own'; h.lie = 1; c.hipF = 1; c.lookK = 0.4; if (face > 0) { c.hy = -0.85; c.hPitch = -1.5; c.spP = -0.04; c.neP = 0.12; c.fLYaw = c.fRYaw = 0.55; c.fLP = c.fRP = 0.35; } else { c.hy = -0.855; c.hPitch = 1.5; c.spP = -0.06; c.chP = -0.1; c.neP = -0.2; c.hdP = -0.25; c.fLYaw = c.fRYaw = 0.35; c.fLP = c.fRP = 1.05; } }
const tmp = { L: { a: null, b: null, k: 0 }, R: { a: null, b: null, k: 0 } };
/** Play keyframes: [[seconds, pose function], ...] with every channel eased from one to the next. scratch = a spare set of channels. */
function frames(x, list) {
  const { c, h, t, spare } = x; let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++; list[i][1](x); if (i === list.length - 1) return; const k = smooth(list[i][0], list[i + 1][0], t); if (k <= 0) return;
  for (const s of ['L', 'R']) { tmp[s].a = h[s].a; h[s].a = null; } const lie = h.lie, legs = h.legs; h.lie = 0; x.c = spare.rest(); list[i + 1][1](x); x.c = c; c.mix(spare, k); h.lie = lerp(lie, h.lie, k); h.legs = k < 0.5 ? legs : h.legs; for (const s of ['L', 'R']) to(h[s], tmp[s].a, h[s].a, k), (h[s].blend = true);
}
const KNEEL = (x) => { const { c, h } = x; h.legs = 'own'; c.hy = -0.45; c.hz = 0; c.fLz = -0.36; c.fLx = 0.03; c.fRz = 0.4; c.fRP = 1.15; c.fRx = 0; c.fLK = 0.12; c.fRYaw = 0.05; };
const UP = {
  prone(x) { lying(x, -1); to(x.h.L, S.ground); to(x.h.R, S.ground); flat(x.c, 'L'); flat(x.c, 'R'); express(x.c, 'groan', 1); },
  supine(x) { lying(x, 1); arm(x.c, 'L', 0.9, 1.4, 0.2, 0.6, 0.8); arm(x.c, 'R', 0.75, 1.5, 0.3, 0.4, 0.8); express(x.c, 'dazed', 1); },
  sitting(x) { const { c, h, clock } = x; h.legs = 'own'; c.hy = -0.86; c.hz = 0.02; c.hPitch = -0.28; c.spP = 0.18; c.chP = 0.2; c.neP = 0.15; c.hdP = 0.1; c.hdR = 0.16 * sin(clock * 7); c.neR = 0.1 * cos(clock * 5); c.fLz = -0.6; c.fRz = -0.68; c.fLK = 0.4; c.fRK = 0.3; c.fLYaw = c.fRYaw = 0.4; c.fRP = -0.3; c.fLx = c.fRx = 0.1; to(h.L, S.behind); to(h.R, S.crown); flat(c, 'L'); c.lookK = 0.3; express(c, 'dazed', 1); c.eyeY = 0.4 * sin(clock * 6); c.eyeP = 0.3 * cos(clock * 6); },
  fours(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.46; c.hz = 0.02; c.hPitch = 1.22; c.spP = 0.12; c.chP = 0; c.neP = 0.1; c.hdP = 0.05; c.fLz = c.fRz = 0.42; c.fLP = c.fRP = 1.25; to(h.L, S.ground); to(h.R, S.ground); flat(c, 'L'); flat(c, 'R'); c.lookK = 0.4; express(c, 'groan', 1); },
  knee(x) { KNEEL(x); const { c, h } = x; c.hPitch = 0.5; c.spP = 0.45; c.chP = 0.2; c.neP = 0.05; to(h.L, S.knee); to(h.R, S.ground); flat(c, 'R'); c.lookK = 0.3; express(c, 'pain', 1); },
  bent(x) { const { c, h } = x; c.hy = -0.13; c.hz = 0.17; c.hPitch = 0.62; c.spP = 0.5; c.chP = 0.18; c.neP = -0.1; c.hdP = -0.2; c.fLx = c.fRx = 0.06; c.fLz = -0.08; to(h.L, S.thigh); to(h.R, S.lowBack); c.lookK = 0.5; express(c, 'groan', 1); },
  upright(x) { const { c, h, clock } = x; c.hy = -0.02; c.hz = -0.05; c.hPitch = -0.1; c.spP = -0.14; c.chP = -0.1; c.neP = 0.04; c.hdP = 0.06; c.chR = 0.05 * sin(clock * 3); c.fLx = c.fRx = 0.05; to(h.R, S.lowBack); to(h.L, S.hip); c.shL = c.shR = 0.12; c.lookK = 0.6; express(c, 'pain', 0.85); },
};
const FALLING = {
  caught(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.05; c.hz = -0.04; c.hPitch = 0.26; c.spP = 0.12; c.neP = -0.1; c.fRz = 0.42; c.fRy = 0.03; c.fRP = 1.05; c.fRx = 0.03; c.fLz = 0.02; },
  lunge(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.21; c.hz = -0.1; c.hPitch = 0.62; c.spP = 0.3; c.chP = 0.1; c.neP = -0.25; c.hdP = -0.1; c.fLz = -0.66; c.fLx = 0.06; c.fLP = -0.15; c.fRz = 0.54; c.fRy = 0.07; c.fRP = 1.25; },
  dip(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.33; c.hz = -0.16; c.hPitch = 1.02; c.spP = 0.3; c.chP = 0.05; c.neP = -0.4; c.hdP = -0.25; c.fLz = 0.14; c.fLP = 0.9; c.fRz = -0.4; c.fRy = 0.2; c.fRx = 0.08; },
  heel(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.06; c.hz = 0.08; c.hPitch = -0.25; c.spP = -0.14; c.neP = 0.25; c.fLz = -0.4; c.fLy = 0.2; c.fLP = -0.5; c.fRz = 0.05; },
  rump(x) { const { c, h } = x; h.legs = 'own'; c.hy = -0.34; c.hz = 0.24; c.hPitch = -0.55; c.spP = -0.05; c.chP = 0.1; c.neP = 0.4; c.hdP = 0.1; c.fLz = -0.62; c.fLy = 0.42; c.fLP = -0.6; c.fRz = -0.42; c.fRy = 0.12; c.fRP = -0.4; },
};
const STUMBLE = [[0, FALLING.caught], [0.3, FALLING.lunge], [0.56, FALLING.dip], [0.86, UP.prone]], STUMBLE_BACK = [[0, FALLING.heel], [0.42, FALLING.rump], [0.72, UP.supine]];
const FROM_FRONT = [[0, UP.prone], [0.24, UP.fours], [0.55, UP.knee], [0.9, UP.bent], [1.35, UP.upright]], FROM_BACK = [[0, UP.supine], [0.36, UP.sitting], [0.68, UP.knee], [0.98, UP.bent], [1.4, UP.upright]], FROM_FEET = [[0, UP.fours], [0.42, UP.knee], [0.8, UP.bent], [1.2, UP.upright]];
/** Clothes slapped clean. */
function dust(x, u) { const { c, h } = x, k = hump(u, 0, 0.25, 1.9, 2.4), n = floor(u / 0.24) % 6; if (k < 0.02) return; to(h.L, n % 2 ? S.thigh : S.pocket); to(h.R, n % 3 ? S.belly : S.thigh); flat(c, 'L'); flat(c, 'R'); lean(c, 0.4 * k, 0.1); c.spY += 0.14 * sin(u * 13) * k; express(c, 'groan', 0.7 * k); c.lookK *= 1 - 0.7 * k; }

const TRUNK = { L: hugging(), R: hugging() }, TREE = leaning();
/** Selfie faces, 1.7 s each. The free hand goes along with it. */
const SMILES = [(x) => { express(x.c, 'grin'); arm(x.c, 'L', 0.95, 0.75, 0.6, 2.0, -0.4); thumb(x.c, 'L'); }, (x) => { express(x.c, 'duck'); to(x.h.L, S.chin); point(x.c, 'L'); x.c.hdR += 0.22; }, (x) => { express(x.c, 'gape'); to(x.h.L, S.antler); flat(x.c, 'L'); x.c.splay = 1; }, (x) => { express(x.c, 'happy'); arm(x.c, 'L', 1.5, 1.35, 0.4, 0.5, -0.6); point(x.c, 'L'); x.c.eyeY = 0.1; x.c.hdR -= 0.15; }];

export const ACTIONS = {
  idle(x) {
    const { c, h, seed, clock } = x, calm = 1 - smooth(0.12, 0.4, x.mood); stance(c, clamp(sin(clock * 0.31 + seed * 20) * 2.4, -1, 1) * calm); if (x.gun) h.gun = x.sit ? 'lap' : carry(x);
    if (x.dusty < 2.4) return dust(x, x.dusty); if (calm < 0.6) { c.hy -= 0.03; c.spP += 0.05; c.chP += 0.05; c.shL += 0.1; c.shR += 0.1; express(c, 'worried', (1 - calm) * 0.7); return; }
    const at = clock + seed * 77, len = 8 + seed * 4, n = floor(at / len), s = holdsLeft(x) ? 'L' : hash(n + seed * 9) < 0.5 ? 'L' : 'R'; BUSINESS[floor(hash(n * 1.7 + seed * 31) * BUSINESS.length) % BUSINESS.length](x, at - n * len, x.gun && h.gun !== 'sling' ? 'L' : s);
  },
  walk(x) { if (x.gun) x.h.gun = carry(x); if (x.dusty < 2.4) dust(x, x.dusty); },
  run(x) { const { c, h, clock } = x; if (x.gun) h.gun = 'port'; c.chP += 0.04; express(c, x.mood > 0.4 ? 'fear' : 'groan', 0.6); c.jaw = Math.max(c.jaw, 0.2 + 0.14 * sin(clock * 9)); },
  sneak(x) {
    const { c, h } = x; crouch(c, 0.17); lean(c, 0.62, 1.05); c.hz += 0.02; c.shL += 0.14; c.shR += 0.14; h.gait = 'sneak'; h.own = true; express(c, 'squint', 0.8); c.pout = 0.5;
    if (x.gun) h.gun = 'low'; else { const w = 0.12 * sin(x.clock * 3); arm(c, 'L', 0.75 + w, 0.35, -0.1, 1.9, 0.9, 0.9); arm(c, 'R', 0.75 - w, 0.35, -0.1, 1.9, 0.9, 0.9); curl(c, 'L', 0.2, 0.5, 0.6); curl(c, 'R', 0.2, 0.5, 0.6); }
  },
  aim(x, kick = 0) {
    const { c, h } = x, a = x.aimYaw, p = x.aimPitch, B = x.sit ? 0.12 : 0.42; if (!x.gun) { arm(c, 'R', 1.45, 0.1, 0, 0.1); point(c, 'R'); express(c, 'focus'); return; }
    h.gun = 'aim'; h.kick = kick; h.own = true; c.hYaw += -B + 0.3 * a; c.spY += 0.15 * a - 0.04; c.chY += 0.35 * a - 0.12; c.neY += B * 0.55 + 0.08 + 0.1 * a; c.hdY += B * 0.45 + 0.08 + 0.1 * a; c.hdR -= 0.16; c.spP += 0.05 - 0.3 * p; c.chP += 0.02 - 0.32 * p; c.neP += 0.16 - 0.16 * p; c.hdP += 0.04 - 0.22 * p; c.hdR -= 0.02;
    c.fLz -= 0.17; c.fRz += 0.15; c.fRYaw += 0.45; c.fLYaw -= 0.05; c.hy -= 0.035; c.prL += 0.3; c.prR += 0.12; c.shR += 0.12; c.shL += 0.06; c.lookK = 0; express(c, 'focus'); c.wink = 1; curl(c, 'R', 0.7, 0.6, 1.2); curl(c, 'L', 0.5, 0.75, 0.8);
    const w = 0.35 + 1.1 * x.mood; h.swayY = 0.011 * w * sin(x.clock * 1.3) + 0.006 * w * sin(x.clock * 3.7); h.swayP = 0.009 * w * sin(x.clock * 1.7 + 1) + (x.mood > 0.6 ? 0.004 * shiver(x.clock) : 0);
  },
  shoot(x) {
    const { c, h, t } = x; if (!x.gun) return; const K = GUNK[x.gun] * (1 - 0.45 * x.fat), r = smooth(0, 0.035, t) * exp(-Math.max(0, t - 0.035) * 6.5); ACTIONS.aim(x, r * K); c.wink = 0; c.chP -= 0.1 * r * K; c.spP -= 0.07 * r * K; c.chY -= 0.13 * r * K; c.hz += 0.045 * r * K; c.shR += 0.2 * r; c.prR -= 0.35 * r; express(c, 'squint', Math.min(1, r * 2.5)); if (r > 0.25) c.lidU = 0;
    // The shotgun is too much gun for most of them.
    if (K > 1.1) { const u = K - 0.75, b = hump(t, 0.02, 0.2, 0.5, 1); c.hz += 0.2 * b * u; c.fRz += 0.32 * b * u; c.fLz += 0.1 * hump(t, 0.12, 0.3, 0.6, 1.1) * u; c.spP -= 0.22 * b * u; c.chP -= 0.12 * b * u; c.neP += 0.2 * b * u; c.hYaw -= 0.25 * b * u; if (b > 0.3) express(c, 'shock', b); }
  },
  reload(x) {
    const { c, h, t, mood } = x; if (!x.gun) return keys(x); const G = BONE.gun, bad = smooth(0.2, 0.9, mood); lean(c, 0.12, -1); c.neP += 0.16; c.hdP += 0.26; c.hdY -= 0.12; c.eyeP += 0.35; c.lookK = 0.12; h.gun = 'bolt'; express(c, bad > 0.5 ? 'worried' : 'focus', 0.9); if (bad > 0.4) { c.chR += 0.012 * shiver(t); h.swayY = 0.01 * bad * shiver(t, 2); }
    if (x.gun === 'crossbow') { // foot in the stirrup, back into it
      const k = hump(t, 0, 0.35, 1.7, 2.1), pull = smooth(0.75, 1.45, t); h.gun = t < 2 ? 'down' : 'bolt'; crouch(c, 0.12 * k * (1 - pull)); lean(c, (1.05 - 0.75 * pull) * k, 0.2); h.bolt = 1 - smooth(0.8, 1.45, t); if (t < 1.75) { c.fRz -= 0.2; to(h.L, STRING.L); to(h.R, STRING.R); fist(c, 'L'); fist(c, 'R'); } else if (t < 2.6) to(h.R, t < 2.15 ? S.pocket : CHAMBER.crossbow); if (pull > 0 && pull < 1) express(c, 'pain', 1); return;
    }
    if (x.gun === 'shotgun') { const u = t % 0.62, n = floor(t / 0.62); h.slide = t < 0.5 ? 0.09 * hump(t, 0.05, 0.16, 0.22, 0.36) : 0; h.bolt = h.slide; if (t < 0.5) return; if (n < 5) to(h.R, S.pocket, CHAMBER.shotgun, smooth(0.12, 0.42, u) * (1 - smooth(0.52, 0.62, u))); curl(c, 'R', 0.6, 0.7, 0.8); return; }
    h.bolt = t < 1.9 ? hump(t, 0.12, 0.28, 1.35, 1.6) : 0; const k = KNOB[x.gun] || KNOB.rifle;
    if (t < 0.4) to(h.R, k); else if (t < 1.25) { const j = bad > 0.4 && t > 0.75 && t < 1.15; to(h.R, S.pocket, CHAMBER.rifle, smooth(0.55, 0.85, t)); if (j) { c.hdP += 0.1 * sin(t * 40); h.R.k = clamp(h.R.k + 0.25 * sin(t * 34), 0, 1); express(c, 'shock', 0.7); } } else if (t < 1.75) to(h.R, k); curl(c, 'R', 0.6, 0.8, 0.8);
  },
  sandwich(x) {
    const { c, h, clock } = x, u = clock % 4.6, up = hump(u, 0, 0.55, 0.95, 1.5), k = hump(u, 1.0, 1.2, 4, 4.5); sling(x); h.item = 'sandwich'; stance(c, 0.7 * sin(clock * 0.4)); to(h.R, S.offered, S.bite, up); curl(c, 'R', 0.75, 0.55, 0.6); if (up > 0.5) { c.lookK = 0.2; express(c, 'gape', 1 - smooth(0.6, 0.75, u)); c.brow = 0.6; } c.hdP += 0.12 * up; c.neP += 0.1 * up;
    c.jaw = Math.max(c.jaw, 0.72 * hump(u, 0.3, 0.52, 0.62, 0.78)); if (k > 0) { express(c, 'bliss', k * 0.75); chew(c, clock, k); c.hdR += 0.09 * sin(clock * 1.4) * k; c.hdP -= 0.12 * k * hump(u, 1.8, 2.4, 3, 3.6); } if (!x.sit && !x.gun) arm(c, 'L', 0.1, 1.2, 0.3, 0.35);
  },
  beer(x) {
    const { c, h, clock } = x, u = clock % 4.4, up = hump(u, 0, 0.45, 1.7, 2.1), dr = hump(u, 0.4, 0.7, 1.45, 1.75); sling(x); h.item = 'beer'; stance(c, -0.6); to(h.R, S.hold, S.sip, up); curl(c, 'R', 0.8, 0.85, 0.9); c.neP -= 0.3 * dr; c.hdP -= 0.32 * dr; c.spP -= 0.1 * dr; c.hz -= 0.02 * dr; c.lookK = 1 - dr; c.pout = 0.7 * up; c.lidU = 1 - 0.7 * dr; c.puff = 0.35 * dr * (0.5 + 0.5 * sin(u * 14));
    const ah = hump(u, 2.0, 2.3, 2.7, 3.1); express(c, 'relief', ah); c.jaw = Math.max(c.jaw, 0.4 * ah); const w = hump(u, 2.9, 3.15, 3.5, 3.8); if (w > 0.02 && !x.sit) { to(h.L, S.wipe); fist(c, 'L'); c.hdY -= 0.2 * w; } else if (!x.sit) { to(h.L, S.hip); curl(c, 'L', 0.1, 0.5, 0.55); } const b = hump(u, 3.75, 3.85, 3.95, 4.2); c.puff += 1.1 * b; c.chP -= 0.06 * b; c.neP += 0.1 * b;
  },
  drink(x) {
    const { c, h, clock } = x, u = (clock + 0.8) % 5, sip = hump(u, 1.4, 1.9, 2.5, 3), bl = hump(u, 0.1, 0.4, 1.1, 1.4); sling(x); h.item = 'mug'; to(h.R, S.hold, sip > 0.01 ? S.sip : S.blow, sip > 0.01 ? sip : 0.75 * hump(u, 0, 0.3, 1.2, 1.6)); curl(c, 'R', 0.7, 1.1, 1.1); lean(c, 0.12 * bl, 0.4); c.hdP += 0.16 * bl; express(c, 'blow', 0.8 * bl); c.pout = Math.max(c.pout, 0.8 * sip); c.lidU *= 1 - 0.6 * sip; c.hdP -= 0.12 * sip; c.lookK = 1 - 0.7 * bl; express(c, 'relief', hump(u, 3, 3.4, 4.2, 4.8)); if (!x.sit) { stance(c, 0.5); to(h.L, S.pocket); }
  },
  phone(x) {
    const { c, h, clock, seed } = x, u = (clock + seed * 5) % 9; sling(x); h.item = 'phone'; const s = hump(u, 4.6, 5.2, 7.4, 8), k = 1 - s; to(h.R, S.screen, S.signal, s); curl(c, 'R', 0.55, 0.45, 0.5); if (s < 0.02) { to(h.L, S.poke); point(c, 'L'); c.aLP = 0; h.at.z = 0.012 * sin(clock * 9) * (sin(clock * 1.7) > 0 ? 1 : 0); }
    c.neP += 0.24 * k; c.hdP += 0.34 * k; c.hdY -= 0.1 * k; c.eyeP += 0.25 * k; c.lookK = 0; express(c, 'content', 0.4 * k); c.neP -= 0.2 * s; c.hdP -= 0.3 * s; c.hdY -= 0.4 * s; c.hYaw += 0.5 * s * sin(u * 2.2); c.hy += 0.05 * s; c.fLP += 0.45 * s; c.fRP += 0.45 * s; express(c, 'puzzled', 0.8 * s); stance(c, 0.5 * k);
  },
  /** Phone at the ear, one finger in the other one. */
  talk(x) { const { c, h, clock } = x, u = clock % 5; sling(x); h.item = 'phone'; to(h.R, S.ear); curl(c, 'R', 0.6, 0.5, 0.6); c.hdR -= 0.12; c.neP += 0.08; stance(c, sin(clock * 0.7)); c.hYaw += 0.2 * sin(clock * 0.5); if (u < 2.4) { to(h.L, S.cup); point(c, 'L'); express(c, 'puzzled', 0.7); } else { arm(c, 'L', 0.75 + 0.15 * sin(clock * 5), 0.7, 0.4, 1.35 + 0.3 * sin(clock * 4), -0.9); flat(c, 'L'); c.splay = 0.8; } c.lookK = 0.4; },
  selfie(x) {
    const { c, h, clock } = x, n = floor(clock / 1.7), u = clock - n * 1.7; sling(x); h.item = 'selfie'; h.cut = n; arm(c, 'R', 1.12, 0.12, 0.1, 0.35, 0.1); fist(c, 'R'); c.hYaw += 0.12; c.spR += 0.14; c.spP -= 0.08; c.chY -= 0.2; c.neY += 0.05; c.hdP -= 0.12; c.neP -= 0.05; c.hdR += 0.16; c.lookK = 0; c.eyeP -= 0.12; c.eyeY -= 0.12; stance(c, 0.9); SMILES[n % 4](x); const f = hump(u, 0, 0.06, 0.1, 0.3); c.hy += 0.015 * f; if (hash(n) > 0.6 && u > 1.2 && u < 1.35) c.lidU = 0;
  },
  /** The birch-bark horn: an artist at work. */
  call(x) {
    const { c, h, clock, seed } = x; if (!x.horn) return ACTIONS.talk(x); const u = (clock + seed) % 6.4, on = hump(u, 0, 0.6, 3.7, 4.2), w = sin(clock * 1.25), l = hump(u, 4.2, 4.6, 5.8, 6.4); sling(x); h.item = 'horn'; h.at.x = 0.05 * (1 - on); h.at.y = -0.2 * (1 - on); h.at.z = -0.1 * (1 - on);
    curl(c, 'R', 0.75, 0.7, 0.75); c.spR += 0.1 * w * on; c.spY += 0.22 * w * on; c.chP -= (0.1 + 0.08 * sin(clock * 0.9)) * on; c.neP -= 0.12 * on; c.hdP -= 0.1 * on; c.hx += 0.035 * w; express(c, 'blow', on); c.lidU *= 1 - 0.92 * on; c.brow += 0.6 * on; c.lookK = 1 - on;
    if (l > 0.02) { to(h.L, S.cup); flat(c, 'L'); c.hdR += 0.2 * l; c.hdY -= 0.35 * l; express(c, 'content', l); c.brow += 0.5 * l; } else { arm(c, 'L', 1.25 + 0.4 * sin(clock * 1.25 + 0.8), 0.95 + 0.35 * cos(clock * 1.25), 0.7, 0.75 + 0.25 * sin(clock * 2.5), 0.6, -0.45 * sin(clock * 1.25), 0); curl(c, 'L', 0.2, 0.05, 0.3); c.splay = 0.6; }
  },
  megaphone(x) { const { c, h, clock } = x, u = clock % 3.2, on = hump(u, 0, 0.2, 2.2, 2.5); sling(x); h.item = 'megaphone'; h.at.y = -0.12 * (1 - on); h.at.z = -0.06 * (1 - on); h.at.x = 0.03 * (1 - on); fist(c, 'R'); lean(c, 0.3 * on, 0.9); c.fLz -= 0.12; to(h.L, S.hip); if (on > 0.5) { h.L.a = null; arm(c, 'L', 1.15 + 0.2 * sin(clock * 8), 0.5, 0.4, 1.5, 0.2); point(c, 'L'); express(c, 'shout', 0.8); c.jaw = 0.35 + 0.25 * sin(clock * 13); } },
  map(x) {
    const { c, h, clock, seed } = x, u = (clock + seed * 3) % 7.5, turn = hump(u, 1.8, 2.5, 4.4, 5.1), up = hump(u, 5.3, 5.6, 6.5, 7); sling(x); h.item = 'map'; h.at.y = -0.02; h.at.turn = 1.35 * turn; curl(c, 'L', 0.7, 0.75, 0.8); curl(c, 'R', 0.7, 0.75, 0.8);
    c.neP += 0.22 * (1 - up); c.hdP += 0.3 * (1 - up); c.hdR += 0.42 * turn; c.neR += 0.14 * turn; c.chR += 0.12 * turn; c.hdY += 0.6 * up * sin(u * 5); c.lookK = 0.1; c.eyeP += 0.2 * (1 - up); c.eyeY += 0.25 * sin(clock * 1.9) * (1 - up); express(c, 'puzzled', 1); stance(c, 0.8 * sin(clock * 0.5));
  },
  binoculars(x) { const { c, h, clock, seed } = x, u = (clock + seed * 4) % 7, on = hump(u, 0, 0.5, 5.2, 5.6), pan = 0.38 * sin(clock * 0.55); sling(x); h.item = 'binoculars'; h.at.y = -0.24 * (1 - on); h.at.z = -0.05 * (1 - on); curl(c, 'L', 0.5, 0.75, 0.8); curl(c, 'R', 0.5, 0.75, 0.8); c.spY += pan * 0.5; c.chY += pan * 0.4; c.hYaw += pan * 0.2; c.spP += 0.07; c.neP += 0.08; c.hdP -= 0.06; c.shL += 0.2 * on; c.shR += 0.2 * on; c.lookK = 1 - on; express(c, on > 0.5 ? 'squint' : 'puzzled', 0.7); },
  /** Down to look at something: a track, a dropping, a dropped rifle. */
  kneel(x) { const { c, h, clock, t } = x, u = Math.max(0, t - 0.35) % 3.6, sn = hump(u, 1.5, 1.9, 2.6, 3); KNEEL(x); sling(x); c.hPitch = 0.34; c.spP = 0.4 - 0.25 * sn; c.chP = 0.16; c.neP = 0.12 - 0.1 * sn; c.hdP = 0.2 - 0.2 * sn; to(h.L, S.knee); to(h.R, S.track, S.chin, sn); curl(c, 'R', 0.6, 0.35 + 0.25 * sin(clock * 6) * (1 - sn), 0.7); c.lookK = 0.25; express(c, sn > 0.5 ? 'squint' : 'focus', 0.9); c.sneer += 0.6 * sn; c.hdP += 0.08 * hump(u, 2.7, 2.85, 2.95, 3.1); },
  nap(x) {
    const { c, h, clock } = x, b = sin(clock * 1.25), on = hump((clock * 1.25) / TAU % 1, 0.05, 0.3, 0.45, 0.6); if (x.gun) h.gun = 'rest'; c.spP += 0.02; c.chP += 0.1 + 0.03 * b; c.neP += 0.24; c.hdP += 0.24; c.hdR += 0.24; c.neR += 0.12; c.lookK = 0; express(c, 'sleep'); c.jaw = 0.1 + 0.28 * on; c.pout = 0.7 * hump((clock * 1.25) / TAU % 1, 0.62, 0.72, 0.8, 0.9); c.puff = 0.5 * c.pout; to(h.L, S.folded); to(h.R, S.folded); flat(c, 'L'); flat(c, 'R'); c.shL += 0.05 * b; c.shR += 0.05 * b; h.hatDown = 1;
  },
  sit(x) {
    const { c, h, clock, seed } = x, u = (clock + seed * 9) % 11; if (x.gun) h.gun = 'rest'; to(h.L, S.thigh); if (u > 6.5) to(h.R, S.chin); else to(h.R, S.thigh); curl(c, 'L', 0.3, 0.3, 0.35); curl(c, 'R', 0.4, 0.5, 0.6); c.chP += 0.05; c.spP += 0.06; lookAbout(x, u); express(c, 'content', 0.35);
  },
  /** Facing the tree. Nothing to see here. */
  pee(x) {
    const { c, h, clock, t, seed } = x, sh = hump(t, 4.6, 4.75, 5.2, 5.4), peek = hump((clock + seed * 3) % 5.5, 3.2, 3.5, 4.2, 4.6); sling(x); c.fLx = c.fRx = 0.09; c.hz -= 0.055; c.hPitch -= 0.1; c.spP -= 0.05; c.chP += 0.04; to(h.R, S.fly); if (x.tree) { TREE.c[2] = -x.tree.near + 0.002; to(h.L, TREE); } else to(h.L, S.hip); curl(c, 'R', 0.6, 0.8, 0.8); flat(c, 'L');
    c.neP -= 0.16; c.hdP -= 0.16; c.hdR += 0.1 * sin(clock * 1.9); c.hx += 0.012 * sin(clock * 1.9); c.lookK = 0; express(c, 'whistle'); c.jaw += 0.04 * sin(clock * 9); c.hy -= 0.03 * abs(sin(t * 16)) * sh; if (peek > 0) { c.neY += 0.5 * peek; c.hdY += 0.65 * peek; c.spY += 0.25 * peek; c.hdP += 0.2 * peek; c.eyeY += 0.4 * peek; }
  },
  /** On the stomach behind a scope. */
  prone(x) {
    const { c, h } = x; h.legs = 'own'; h.lie = 1; c.hipF = 1; c.hy = -0.86; c.hPitch = 1.46; c.spP = -0.2; c.chP = -0.24; c.neP = -0.38; c.hdP = -0.46; c.fLx = 0.12; c.fRx = 0.16; c.fLYaw = c.fRYaw = 0.6; c.fLP = c.fRP = 1.05; c.lookK = 0; c.shL = c.shR = 0.35; express(c, 'focus');
    if (x.gun) { h.gun = 'aim'; h.own = true; c.wink = 1; c.hdR -= 0.1; curl(c, 'R', 0.7, 0.6, 1.2); curl(c, 'L', 0.5, 0.75, 0.8); h.swayY = 0.002 * sin(x.clock); h.swayP = 0.002 * sin(x.clock * 1.4); } else { to(h.L, S.ground); to(h.R, S.ground); }
  },
  /** Hugging a trunk that is not much of a refuge. */
  climb(x) {
    const { c, h, t, clock } = x, up = x.rise, T = x.tree || { near: 0.24, r: 0.2 }, w = t * 9, slip = up ? 0 : hump(clock % 4.2, 2.6, 3.7, 3.85, 4); sling(x); h.legs = 'own'; c.hz = -Math.max(0, T.near - 0.2); c.hPitch = 0.12; c.spP = 0.05; c.hy = 0.06 - 0.09 * slip + (up ? 0.03 * sin(w * 2) : 0);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1, r = up ? 0.17 * sin(w + (k > 0 ? 0 : PI)) : 0.05 * k; to(h[s], hug(TRUNK[s], T.near, T.r, 1.5 + r)); curl(c, s, 0.2, 0.35, 0.4); }
    const L = up ? 0.15 * sin(w + PI) : 0.04, R = up ? 0.15 * sin(w) : -0.03; c.fLx = c.fRx = Math.min(0.12, T.r * 0.55); c.fLz = c.fRz = -T.near - T.r * 0.45; c.fLy = 0.3 + L; c.fRy = 0.3 + R; c.fLK = c.fRK = 1.05; c.fLP = c.fRP = 0.45; c.fLYaw = c.fRYaw = -0.5;
    if (up) { c.chR += 0.12 * sin(w); c.neP -= 0.15; c.lookK = 0.2; express(c, 'fear'); } else { c.hdY += 0.95; c.neY += 0.35; c.hdP += 0.32; c.hdR -= 0.1; c.lookK = 0.45; express(c, 'fear'); c.hx += 0.004 * shiver(clock); c.eyeP += 0.3; }
  },
  wave(x) {
    const { c, h, clock } = x;
    if (x.thrown < 0.5) { const u = x.thrown; arm(c, 'R', lerp(2.7, 0.8, smooth(0.02, 0.22, u)), 0.4, 0.2, lerp(1.7, 0.2, smooth(0, 0.2, u))); arm(c, 'L', 1.3, 0.6, 0, 0.4); lean(c, 0.5 * smooth(0, 0.25, u), 0.8); c.chY += lerp(-0.6, 0.6, smooth(0, 0.22, u)); c.fLz -= 0.25; express(c, 'fear'); return; }
    const s = x.gun && carry(x) !== 'sling' ? 'L' : 'R', k = s === 'L' ? 1 : -1, big = 0.5 + 0.5 * x.mood; if (x.gun) h.gun = s === 'L' ? 'shoulder' : 'sling'; arm(c, s, 1.9 + 0.15 * big, 1.35, 1.5, 0.75 + 0.55 * sin(clock * 9), 0, 0.25 * sin(clock * 9 - 0.8)); flat(c, s); c.splay = 0.7; c.spR += k * 0.1; c.hdR += k * 0.12; c.hy += 0.02 * abs(sin(clock * 4.5)); c.fLP += 0.3 * big * abs(sin(clock * 4.5)); c.fRP += 0.3 * big * abs(sin(clock * 4.5)); express(c, x.mood > 0.7 ? 'fear' : 'happy'); if (x.mood <= 0.7) c.jaw = 0.2 + 0.12 * sin(clock * 7);
  },
  point(x) {
    const { c, h, clock } = x, s = x.gun ? 'L' : 'R', k = s === 'L' ? 1 : -1, a = clamp(x.lookY ?? 0, -0.9, 0.9), e = clamp(x.lookP ?? 0, -0.6, 0.6), hop = abs(sin(clock * 5.2)) * smooth(0.2, 0.6, x.mood + 0.3); if (x.gun) h.gun = carry(x) === 'sling' ? 'sling' : 'low'; h[s].base = 'arm';
    arm(c, s, 1.5 + e + 0.03 * sin(clock * 10.4), clamp(-k * a * 0.8, -0.35, 1.2), 0, 0.06 + 0.1 * hop); point(c, s); c.chY += 0.3 * a - k * 0.22; c.spY += 0.2 * a - k * 0.1; lean(c, 0.24, 0.9); c.fLz -= 0.1; c.hy += 0.02 * hop; if (s === 'L') { c.prL += 0.4; c.shL += 0.15; } else { c.prR += 0.4; c.shR += 0.15; }
    const back = hump(clock % 3.1, 1.5, 1.75, 2.2, 2.5); c.lookK = 1 - back; c.hdY -= k * 0.8 * back; c.neY -= k * 0.3 * back; express(c, 'gape', 1); c.jaw = 0.3 + 0.2 * sin(clock * 11);
  },
  fish(x) {
    const { c, h, clock, t } = x, u = clock % 7, j = hump(u, 4.8, 4.92, 5.05, 5.7), cast = t < 1.3 ? hump(t, 0.1, 0.5, 0.55, 0.8) : 0; sling(x); h.item = 'rod'; arm(c, 'R', 0.32 + 1.1 * cast + 0.3 * j, 0.25, 0.05, 1.5 + 0.6 * cast + 0.25 * j, -0.05, 0, 0.1); fist(c, 'R'); to(h.L, REEL); curl(c, 'L', 0.7, 0.8, 0.85); stance(c, 0.6); c.spP -= 0.05 + 0.18 * j; c.hy -= 0.05 * j; c.lookK = 0.3; c.hdP += 0.1; express(c, 'content', 0.5); if (j > 0.05) express(c, 'gape', j); const d = hump(u, 5.7, 6, 6.5, 7); c.neP += 0.2 * d; c.shL -= 0.1 * d; c.shR -= 0.1 * d;
  },
  cook(x) { const { c, h, clock } = x, u = clock % 6.5, taste = hump(u, 3.6, 4, 4.5, 5); sling(x); h.item = 'spatula'; lean(c, 0.62 - 0.35 * taste, 0.35); crouch(c, 0.05); arm(c, 'R', 0.75 + 0.8 * taste, 0.1 - 0.1 * taste, -0.1 - 0.4 * taste, 0.6 + 1.35 * taste + 0.06 * sin(clock * 5), 0.5, 0, 0.55 * (1 - taste) + 0.14 * sin(clock * 5)); c.aRA += 0.12 * sin(clock * 2.5) * (1 - taste); fist(c, 'R'); to(h.L, S.thigh); c.lookK = 0.1; express(c, 'content', 0.8); c.puff += 0.5 * taste; if (taste > 0.5) express(c, 'bliss', 1); },
  dance(x) {
    const { c, h, clock, seed } = x, b = clock * PI * 2.1, n = floor(clock / 2.86 + seed * 4) % 4, k = abs(sin(b)), s = sin(b); sling(x); h.cut = n; crouch(c, 0.05 + 0.055 * k); c.hx += 0.055 * s; c.hRoll += 0.13 * s; c.spR -= 0.15 * s; c.neP += 0.1 * k; c.hdR += 0.08 * s; c.fLx = c.fRx = 0.06; if (s > 0) c.fLP += 0.45 * s; else c.fRP -= 0.45 * s; express(c, n === 2 ? 'duck' : 'happy'); c.lookK = 0.5;
    if (n === 0) { arm(c, 'L', 0.55, 1.1, 0.1, 1.75 + 0.3 * s, 0.3); arm(c, 'R', 0.55, 1.1, 0.1, 1.75 - 0.3 * s, 0.3); fist(c, 'L'); fist(c, 'R'); c.chY += 0.24 * s; } else if (n === 1) { const u = s > 0; arm(c, 'R', u ? 2.35 : 0.5, u ? 0.9 : -0.3, 0.2, u ? 0.15 : 0.5); point(c, 'R'); to(h.L, S.hip); c.spY += u ? -0.2 : 0.3; c.neP -= u ? 0.2 : 0; } else if (n === 2) { arm(c, 'L', 1.35 + 0.35 * s, 1.45, 0, 1.9); arm(c, 'R', 1.35 + 0.35 * s, 1.45, 0, 1.9); fist(c, 'L'); fist(c, 'R'); c.neP -= 0.22 * s; } else { arm(c, 'L', 1.55, 0.35, 0.2, 0.5 + 0.9 * k, 0.8); arm(c, 'R', 1.55, 0.35, 0.2, 0.5 + 0.9 * k, 0.8); fist(c, 'L'); fist(c, 'R'); c.hz += 0.05 * s; c.hPitch += 0.12 * s; }
  },
  /** If I do not move, this is not happening. */
  freeze(x) {
    const { c, h, t, clock } = x, e = smooth(0.25, 3.2, t), q = shiver(clock); h.stiff = 1; c.hz += 0.05; c.hPitch -= 0.05; c.spP -= 0.07; c.chP -= 0.04; c.neP += 0.02; c.shL += 0.42; c.shR += 0.42; c.fLx -= 0.03; c.fRx -= 0.03; c.hx += 0.003 * q; c.fLK -= 0.2; c.fRK -= 0.2; express(c, 'shock'); c.jaw = lerp(0.12, 0.42, smooth(0.5, 1.6, t)); c.lookK = 1; c.splay = 0.9;
    if (x.item) { h.item = x.item; if (x.item === 'sandwich') { to(h.R, S.bite, S.wilted, 0.18 + 0.82 * e); c.puff = 0.55; c.jaw *= 0.55; curl(c, 'R', 0.75, 0.55, 0.6); } else if (x.item === 'horn' || x.item === 'binoculars' || x.item === 'map' || x.item === 'megaphone') { h.at.y = -0.03 - 0.2 * e; h.at.z = -0.05 - 0.05 * e; } else to(h.R, x.item === 'phone' ? S.screen : S.hold, S.wilted, e); }
    if (x.gun) { h.gun = x.item ? 'sling' : 'low'; h.swayP = 0.012 * q; } else if (!x.item) { arm(c, 'R', 0.42, 0.7, 0.25, 1.85 - 0.25 * e, 0.9, -0.5); flat(c, 'R'); } if (!x.gun || x.item) { arm(c, 'L', 0.42, 0.7, 0.25, 1.85 - 0.2 * e, 0.9, -0.5); flat(c, 'L'); }
  },
  /** Legs somewhere, arms everywhere. Four schools of thought. */
  panic(x) {
    const { c, h, clock, seed } = x, n = x.gun ? 3 : floor(seed * 53) % 4, w = clock * 13, back = hump((clock + seed * 2) % 2.3, 0.5, 0.75, 1.3, 1.6); h.gait = 'panic'; h.own = true; c.spP -= 0.2; c.chP -= 0.06; express(c, 'scream'); c.jaw = 0.85 + 0.2 * sin(clock * 7); c.lookK = 0.15; c.neY += 0.55 * back; c.hdY += 0.75 * back; c.spY += 0.25 * back; c.splay = 1; if (x.item) h.item = null;
    if (n === 0) { arm(c, 'L', 2.75 + 0.2 * sin(w), 1.1, 0.4, 0.35 + 0.35 * sin(w * 0.9)); arm(c, 'R', 2.75 + 0.2 * cos(w * 1.1), 1.1, 0.4, 0.35 + 0.35 * cos(w)); flat(c, 'L'); flat(c, 'R'); } else if (n === 1) { const a = clock * 11; for (const s of ['L', 'R']) { const f = a + (s === 'L' ? 0 : 2.4); arm(c, s, 1.55 + 1.35 * sin(f), 0.75 + 0.75 * cos(f), 0.3, 0.3 + 0.2 * sin(f * 2)); flat(c, s); } } else if (n === 2) { if (x.hat) to(h.R, S.crown); else arm(c, 'R', 1.6, 0.2, 0, 0.7 + 0.5 * sin(w), 1, -0.6); arm(c, 'L', 1.5 + 0.4 * sin(w), 0.4, 0.2, 0.5 + 0.4 * cos(w), 1, -0.6); flat(c, 'L'); } else { if (x.gun) h.gun = 'hand'; arm(c, 'R', 2.45 + 0.25 * sin(w * 0.7), 1.0, 0.7, 0.55 + 0.3 * cos(w * 0.7)); arm(c, 'L', 1.5 + 0.8 * sin(w * 0.8), 1.0, 0.4, 0.5 + 0.4 * cos(w)); if (x.gun) fist(c, 'R'); else flat(c, 'R'); flat(c, 'L'); }
  },
  cower(x) {
    const { c, h, clock, t, seed } = x, q = shiver(clock), peek = hump((clock + seed * 2) % 3, 1.7, 1.9, 2.3, 2.6) * smooth(0.6, 1, t); sling(x); if (x.gun) h.gun = 'ground'; crouch(c, 0.5); c.hz += 0.14; c.hPitch = 0.62; c.spP = 0.62; c.chP = 0.38; c.neP = 0.35 - 0.6 * peek; c.hdP = 0.3 - 0.5 * peek; c.hx += 0.005 * q; c.chR += 0.012 * q; c.fLP = c.fRP = 0.62; c.fLx = c.fRx = 0.03; c.fLz -= 0.05; c.fLK = c.fRK = 0.2; c.shL = c.shR = 0.45; to(h.L, S.helmet); to(h.R, S.helmet); curl(c, 'L', 0.2, 0.45, 0.5); curl(c, 'R', 0.2, 0.45, 0.5); express(c, peek > 0.4 ? 'fear' : 'pain'); c.lookK = 0.8 * peek; h.legs = 'own';
  },
  /** Sideways, through the air, into whatever is there. */
  dive(x) {
    const { c, h, t, side } = x, fly = smooth(0, 0.12, t), land = smooth(0.34, 0.5, t), up = hump(t, 0.85, 1.05, 9, 10), arc = 0.34 * sin(PI * clamp(t / 0.44)); h.legs = 'own'; h.lie = land; h.own = true; if (x.gun) h.gun = 'hand'; c.hipF = fly; c.hy = lerp(0, -0.7, fly) * (1 - land) + land * -0.855 + arc; c.hPitch = 1.42 * fly; c.hRoll = -0.7 * side * fly * (1 - land); c.spP = -0.2 * fly; c.chP = -0.2; c.neP = -0.3 - 0.2 * up; c.hdP = -0.3 - 0.2 * up; c.lookK = up; const k = 1 - land;
    c.fLy = 0.12 * k; c.fRy = 0.25 * k; c.fLz = 0.1 * k; c.fRz = 0.28 * k; c.fLP = c.fRP = 1; c.fLYaw = c.fRYaw = 0.35; c.fLx = 0.05; c.fRx = 0.1; arm(c, 'L', 2.6, 0.55, 0.2, 0.25 + 0.35 * land, 0.6); arm(c, 'R', 2.75, 0.45, 0.2, 0.2 + 0.4 * land, 0.6); flat(c, 'L'); if (!x.gun) flat(c, 'R'); c.splay = 0.9; if (land > 0.5) { to(h.L, S.reach); if (!x.gun) to(h.R, S.reach); } express(c, t < 0.5 ? 'scream' : 'groan');
  },
  /** Loses the argument with a root: one foot stays, the other lunges after the rest of him, the arms go round. Then flat. */
  trip(x) {
    const { c, h, t } = x, reach = smooth(0.36, 0.6, t); h.own = true; if (x.gun) h.gun = 'hand'; frames(x, x.backward ? STUMBLE_BACK : STUMBLE);
    for (const s of ['L', 'R']) { const f = t * 17 + (s === 'L' ? 0.4 : 2.3); arm(c, s, lerp(1.5 + 1.35 * sin(f), x.backward ? 0.5 : 2.3, reach), lerp(0.85 + 0.5 * cos(f), 0.5, reach), 0.3, 0.3); flat(c, s); } if (x.gun) fist(c, 'R');
    if (t > 0.74 && !x.backward) { to(h.L, S.reach); if (!x.gun) to(h.R, S.reach); } c.splay = 1; c.lookK = 0; c.eyeP += 0.25; express(c, t < 0.24 ? 'shock' : t < 1 ? 'scream' : 'pain');
  },
  getup(x) { const { h } = x; if (x.gun) h.gun = x.t < 0.75 ? 'ground' : 'low'; frames(x, x.from === 'back' ? FROM_BACK : x.from === 'front' ? FROM_FRONT : FROM_FEET); if (x.t > 1.7) dust(x, x.t - 1.7); },
  limp(x) { const { c, h, clock } = x; h.gait = 'limp'; if (x.gun) sling(x); to(h.R, x.seed > 0.4 ? S.lowBack : S.rump); curl(c, 'R', 0.2, 0.3, 0.35); arm(c, 'L', 0.35, 1.1, 0.3, 0.7 + 0.1 * sin(clock * 3)); c.neP += 0.08; c.lookK = 0.6; const s = 0.5 + 0.5 * sin(x.phase * TAU - 0.4); express(c, 'groan'); if (s > 0.6) express(c, 'pain', (s - 0.6) * 2.5); },
  crutches(x) { const { c, h } = x; h.gait = 'crutches'; sling(x); h.crutch = true; fist(c, 'R'); c.shR += 0.3; c.spP += 0.06; arm(c, 'L', 0.45, 1.2, 0.3, 0.6); express(c, 'groan', 0.9); c.lookK = 0.7; },
  shakefist(x) { const { c, h, clock } = x, s = x.gun ? 'L' : 'R', k = s === 'L' ? 1 : -1, w = sin(clock * 15), u = clock % 2.8 < 1.7; if (x.gun) h.gun = 'low'; h[s].base = 'arm'; if (u) { arm(c, s, 1.45 + 0.1 * w, 0.55, 0.35, 1.75 + 0.3 * w, 0.2); fist(c, s); } else { arm(c, s, 1.35, 0.1, 0, 0.35 + 0.16 * w); point(c, s); } if (!x.gun) { to(h.L, S.hip); curl(c, 'L', 0.1, 0.5, 0.55); } c.chY -= k * 0.12; lean(c, 0.3, 1.1); c.fLz -= 0.16; c.hy += 0.012 * w; c.shL += 0.15; c.shR += 0.15; express(c, 'shout'); c.jaw = 0.45 + 0.3 * sin(clock * 12); },
  /** In the air without a body of one's own. */
  fall(x) { const { c, clock } = x, w = clock * 12; for (const s of ['L', 'R']) { const f = w + (s === 'L' ? 0 : 2); arm(c, s, 1.7 + 0.9 * sin(f), 1 + 0.4 * cos(f), 0.3, 0.4); flat(c, s); } c.splay = 1; c.spP -= 0.25; x.h.legs = 'own'; c.hipF = 1; c.fLz = 0.25 * sin(w * 0.8); c.fRz = -c.fLz; c.fLy = c.fRy = 0.2; c.fLP = c.fRP = 0.8; express(c, 'scream'); },
};
/** Pockets, all of them, twice. The truck keys were here a minute ago. */
function keys(x) { const { c, h, clock } = x, n = floor(clock / 0.55) % 6; to(h.L, n === 2 || n === 5 ? S.breast : n === 3 ? S.rump : S.pocket); to(h.R, n === 1 || n === 4 ? S.breast : n === 3 ? S.rump : S.pocket); flat(c, 'L'); flat(c, 'R'); c.neP += 0.2; c.hdP += 0.3; c.hYaw += 0.12 * sin(clock * 5); c.lookK = 0.2; express(c, 'worried'); }
const holdsLeft = (x) => !!x.gun && x.h.gun !== 'sling';
const GUNK = { rifle: 1, scoped: 1.1, shotgun: 2.1, crossbow: 0.35, dart: 0.4 };
const onGun = (c, a, m, e) => ({ bone: { L: BONE.gun, R: BONE.gun }, c, a, m, e, f: 0 });
const KNOB = { rifle: onGun([0.07, 0.012, 0.012], [-0.35, 0.25, -0.85], [-0.6, 0.7, -0.35], [0.85, -0.3, 0.4]), dart: onGun([0.05, 0.062, 0.012], [-0.5, 0.1, -0.85], [-0.4, -0.85, -0.2], [0.85, -0.2, 0.4]) }; KNOB.scoped = KNOB.rifle;
const CHAMBER = { rifle: onGun([0.03, 0.085, -0.03], [-0.75, 0.1, -0.6], [-0.2, -0.95, 0.1], [0.85, -0.2, 0.4]), shotgun: onGun([0.012, -0.05, -0.08], [-0.55, 0.1, -0.8], [-0.1, 0.95, 0.1], [0.75, -0.6, 0.4]), crossbow: onGun([0.03, 0.085, -0.12], [-0.75, 0.1, -0.6], [-0.2, -0.95, 0.1], [0.85, -0.2, 0.4]) };
const STRING = { L: onGun([0.075, 0.075, -0.17], [-0.3, -0.75, -0.55], [-0.25, 0.4, -0.85], [0.9, 0.2, 0.4]), R: onGun([0.075, 0.075, -0.17], [-0.3, -0.75, -0.55], [-0.25, 0.4, -0.85], [0.9, 0.2, 0.4]) };
const REEL = { bone: { L: BONE.item, R: BONE.item }, c: [0.03, -0.03, -0.06], a: [-0.7, 0.35, -0.5], m: [-0.5, 0.6, -0.4], e: [0.75, -0.65, 0.2], f: 0 };
/** Other names for the same things. */
export const ALIAS = { eat: 'sandwich', stand: 'idle', sleep: 'nap', crouch: 'kneel', track: 'kneel', flee: 'panic', scream: 'panic', stumble: 'trip', bolt: 'reload', text: 'phone', photo: 'selfie', horn: 'call', radio: 'talk', coffee: 'drink', swim: 'panic', hide: 'cower', stagger: 'trip', cheer: 'dance' };
/** What a seated person can do without getting up. */
export const SEATED = new Set(['sit', 'nap', 'sandwich', 'beer', 'drink', 'phone', 'talk', 'call', 'map', 'binoculars', 'idle', 'cook', 'point', 'wave', 'selfie', 'shakefist', 'fish']);
/** Which thing an action brings along. */
export const BRINGS = { sandwich: 'sandwich', beer: 'beer', drink: 'mug', phone: 'phone', talk: 'phone', selfie: 'selfie', map: 'map', binoculars: 'binoculars', fish: 'rod', cook: 'spatula', megaphone: 'megaphone' };
