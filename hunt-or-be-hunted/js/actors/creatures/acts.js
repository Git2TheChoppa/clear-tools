// What a body does: every gait and action as a function that fills in a Pose (see rig.js). No canned clips, only clocks, curves and noise.
// a: {t: seconds into the action, T: running clock, stroke: swimming clock, rig, st: caller's state, rnd, alert, water, near} . Angles in radians, + lifts the nose, or the tail.
import { clamp, lerp, noise2, smooth } from '../../core/math.js';
import { BRAWL, TIMING as BRAWLS } from './brawl.js';

const { sin, cos, PI, max, min, abs, exp } = Math, TAU = PI * 2;
/** Up over [a,b], down over [c,d]. */
const bump = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
const FL = 0, FR = 1, HL = 2, HR = 3;

/** Seconds a one-shot action takes, how fast it is blended in, whether it asks for the gallop, and whether a falling st.k starts it over. Anything not listed holds and blends in 0.3 s. */
export const TIMING = {
  toss: { len: 1.1, in: 0.07 }, kick: { len: 0.8, in: 0.07 }, hit: { len: 0.7, in: 0.05 }, rear: { len: 1.5, in: 0.14 }, lunge: { len: 0.7, in: 0.09 }, swipe: { len: 2, in: 0.12, beat: true }, shake: { len: 1.7, in: 0.15 }, call: { len: 3.4, in: 0.25 },
  charge: { in: 0.28, gallop: true }, tumble: { in: 0.12, beat: true }, lock: { in: 0.16 }, lie: { in: 0.9 }, sit: { in: 0.55 }, stand: { in: 0.5 }, graze: { in: 0.75 }, howl: { in: 0.5 }, roar: { in: 0.16 }, swim: { in: 0.5 }, sniff: { in: 0.45 }, selfie: { in: 0.3 }, paw: { in: 0.22 }, stalk: { in: 0.4, beat: true }, ...BRAWLS,
};

// ---------- standing and going, by family ----------
function idle(p, a, k) {
  const { T, rnd, alert } = a, calm = 1 - alert, sway = noise2(T * 0.12 + rnd * 9, 1.5); p.x += 0.022 * sway * k * a.g; p.roll += 0.014 * sway * k; p.pitch += 0.006 * noise2(T * 0.17, rnd * 7) * k; p.y -= 0.008 * k * a.g;
  p.neck += (0.05 * noise2(T * 0.21 + rnd * 5, 4) * calm + 0.012 * sin(T * 1.5)) * k; p.head += 0.05 * noise2(T * 0.27 + rnd * 3, 8) * k * calm; p.headYaw += 0.22 * noise2(T * 0.15 + rnd * 11, 3) * k * calm * (1 - min(1, abs(a.yaw) * 2)); p.headRoll += 0.03 * noise2(T * 0.2, 12 + rnd) * k;
  p.tailSide += 0.12 * sin(T * 1.7 + rnd * 5) * noise2(T * 0.4, rnd * 3) * k; chew(p, a, k * calm * smooth(-0.1, 0.25, noise2(T * 0.09 + rnd * 4, 21)));
}
const chew = (p, a, k) => { if (k <= 0 || a.kind === 'wolf' || a.kind === 'costume') return; const c = a.T * 7.6; p.jaw += 0.075 * k * max(0, sin(c)); p.jawSide += 0.12 * k * cos(c); p.lip += 0.05 * k * sin(c + 1); };

const GAITS = {
  moose(p, a, r) {
    const [w, t, g] = r.w, m = r.moving, f = r.phase * TAU, q = a.g, v = r.v, hold = clamp(v / 1.4);
    if (w * m > 0.01) { const k = w * m * hold; p.y += q * k * -0.012; p.pitch += k * 0.016 * cos(2 * f - 5.9); p.roll += k * 0.02 * sin(f - 0.6); p.x += q * k * 0.018 * sin(f - 1.2); p.bend += k * 0.045 * sin(f - 0.4); p.neck += k * (-0.05 - 0.05 * cos(2 * f - 9.05)); p.head += k * (0.02 + 0.028 * cos(2 * f - 9.6)); p.headYaw += k * 0.03 * sin(f); p.tailSide += k * 0.06 * sin(f); }
    if (t * m > 0.01) { const k = t * m; p.y += q * k * (0.01 - 0.034 * cos(2 * (f - TAU * 0.79))); p.pitch += k * 0.02; p.roll += k * 0.018 * sin(f); p.neck += k * (0.14 + 0.025 * cos(2 * (f - TAU * 0.74))); p.head += k * (0.16 - 0.03 * cos(2 * (f - TAU * 0.78))); p.arch += k * 0.02 * sin(2 * f); }
    if (g * m > 0.01) { const k = g * m; p.y += q * k * (-0.02 + 0.055 * cos(f - TAU * 0.57)); p.pitch += k * 0.075 * cos(f - TAU * 0.9); p.arch += k * (0.02 + 0.13 * cos(f - TAU * 0.6)); p.neck += k * (0.03 - 0.085 * cos(f - TAU * 0.97)); p.head += k * (0.26 + 0.05 * cos(f - TAU * 0.95)); p.tail += k * 0.4; p.earL -= k * 0.3; p.earR -= k * 0.3; }
  },
  wolf(p, a, r) {
    const [w, t, g] = r.w, m = r.moving, f = r.phase * TAU;
    if (w * m > 0.01) { const k = w * m; p.neck += k * (-0.22 + 0.04 * cos(2 * f)); p.head += k * 0.1; p.roll += k * 0.03 * sin(f - 0.6); p.bend += k * 0.09 * sin(f - 0.4); p.y -= k * 0.012; p.blade += k * 0.008 * sin(f); p.tail -= k * 0.05; p.tailSide += k * 0.12 * sin(f); }
    if (t * m > 0.01) { const k = t * m; p.neck += k * -0.2; p.head += k * 0.14; p.y += k * (-0.012 - 0.013 * cos(2 * (f - TAU * 0.79))); p.roll += k * 0.015 * sin(f); p.tail += k * 0.1; p.tailSide += k * 0.07 * sin(f); }
    if (g * m > 0.01) { const k = g * m; p.y += k * (-0.03 + 0.045 * cos(f - TAU * 0.57)); p.pitch += k * 0.11 * cos(f - TAU * 0.9); p.arch += k * (0.04 + 0.36 * cos(f - TAU * 0.6)); p.neck += k * (-0.26 - 0.1 * cos(f - TAU * 0.95)); p.head += k * 0.28; p.tail += k * (0.55 + 0.12 * sin(f)); p.earL -= k * 0.7; p.earR -= k * 0.7; p.jaw += k * 0.22; }
  },
  bear(p, a, r) {
    const [w, t, g] = r.w, m = r.moving, f = r.phase * TAU;
    if ((w + t) * m > 0.01) { const k = (w + t) * m; p.neck += k * (-0.16 + 0.05 * cos(2 * f)); p.head += k * 0.08; p.roll += k * 0.055 * sin(f - 0.7); p.x += k * 0.03 * sin(f - 1.2); p.bend += k * 0.1 * sin(f - 0.3); p.neckYaw += k * 0.1 * sin(f - 0.9); p.y -= k * 0.015; p.pitch += k * 0.02 * cos(2 * f); }
    if (g * m > 0.01) { const k = g * m; p.y += k * (-0.05 + 0.075 * cos(f - TAU * 0.57)); p.pitch += k * 0.16 * cos(f - TAU * 0.9); p.arch += k * (0.08 + 0.34 * cos(f - TAU * 0.6)); p.neck += k * (-0.12 - 0.13 * cos(f - TAU * 0.95)); p.head += k * (0.22 + 0.08 * cos(f)); p.earL -= k * 0.6; p.earR -= k * 0.6; p.jaw += k * 0.25; }
  },
  /** Two men. The one in front can see a little. The one behind is guessing. */
  costume(p, a, r) {
    const m = r.moving, f = r.phase * TAU, run = clamp((r.v - 2) / 3), k = m * (1 + 0.8 * run), late = 0.9 + 0.5 * noise2(a.T * 0.3, 3); p.y += k * 0.016 * (cos(2 * f) + cos(2 * (f - late))); p.pitch += k * 0.02 * (cos(2 * f) - cos(2 * (f - late))); p.roll += k * 0.05 * sin(f - 0.5); p.bend += k * (0.07 * sin(f) + 0.06 * sin(f - late)); p.arch += k * 0.05 * sin(2 * f - late); p.neck += k * 0.06 * sin(2 * f + 0.6); p.headRoll += k * 0.11 * sin(f + 0.5); p.head += k * 0.06 * sin(2 * f); p.tailSide += k * 0.4 * sin(f - 1);
  },
};

// ---------- actions ----------
const A = {
  graze(p, a) {
    const { T, rnd, g } = a, u = (T / 13 + rnd) % 1, up = bump(u, 0.78, 0.83, 0.94, 1), tug = sin(T * 5.2), low = 1 - up, bear = a.kind === 'bear', wet = a.water > 0.22 * g;
    p.down = low; p.mouth = (wet ? a.surface - (0.05 + 0.1 * max(0, noise2(T * 0.35, rnd * 5))) * g : a.ground + (bear ? 0.06 : 0.17 * g)) + 0.025 * g * max(0, tug); p.head = lerp(-0.15, bear ? -1.02 : wet ? -0.5 : -0.78, low) + 0.05 * tug * low; p.neck -= 0.12 * up;
    p.y -= (wet ? 0.03 : bear ? 0.08 : 0.1) * g * low; p.pitch -= (wet ? 0.04 : bear ? 0.15 : 0.12) * low; p.neckYaw += 0.3 * noise2(T * 0.11 + rnd * 3, 5) * low; p.headYaw *= 1 - 0.6 * low;
    p.stand(FL, 0.07 * g, -0.22 * g); p.stand(FR, 0.05 * g, 0.12 * g); p.stand(HL, 0, 0.08 * g);
    p.jaw += low * 0.16 * max(0, tug) + (bear ? 0.2 * max(0, sin(T * 9)) : 0); chew(p, a, up * 1.2); p.earL += 0.1; p.earR -= 0.15; p.lid = max(p.lid, 0.22 * low);
  },
  charge(p, a) { const k = a.kind === 'bear' ? 0.35 : 1; p.neck = p.neck * 0.5 - (k < 1 ? 0.12 : 0.6); p.head = p.head * 0.3 - (k < 1 ? -0.1 : 0.66); p.y -= 0.035 * a.g; p.pitch -= 0.03; p.wide = 1; p.cross = 0.3; p.earL = p.earR = -1; p.jaw += k < 1 ? 0.5 : 0.08; p.lip += k < 1 ? 0.6 : 0; },
  lock(p, a) {
    const { T, st, g, rnd } = a, push = clamp(st.push || 0, -1, 1), on = max(0, push), off = max(0, -push), n = noise2(T * 0.9 + rnd * 7, 2), n2 = noise2(T * 1.3, 9 + rnd), shiver = sin(T * 33) * 0.004, eye = clamp(a.seenFrom * 3.5, -1, 1); // he glares past his own brow tines, with the eye that is on your side
    p.neck = -0.7 + 0.05 * n + shiver + a.pitch * 0.42; p.head = -0.82 + 0.08 * n2 - 0.06 * on + a.pitch * 0.62; p.headRoll = 0.13 * n - 0.17 * eye; p.neckYaw = 0.1 * n2 - 0.24 * eye; p.headYaw = 0; p.y -= (0.09 + 0.05 * abs(push)) * g; p.pitch += -0.07 - 0.05 * on + 0.04 * off; p.z -= (0.13 * push + 0.03 * n) * g; p.roll += 0.05 * n; p.arch += 0.07 * on - 0.02 + shiver * 2; p.bend += 0.07 * n2;
    p.stand(FL, 0.11 * g, (-0.12 - 0.12 * off + 0.12 * on) * g); p.stand(FR, 0.11 * g, (-0.02 - 0.18 * off + 0.22 * on) * g); p.stand(HL, 0.09 * g, (0.13 + 0.2 * on - 0.1 * off) * g); p.stand(HR, 0.09 * g, (0.28 + 0.1 * on - 0.12 * off) * g); p.wide = 1; p.earL = p.earR = -0.9; p.jaw += 0.06 + 0.05 * n; p.tail += 0.3;
  },
  kick(p, a) {
    const { t, g } = a, wind = bump(t, 0, 0.11, 0.12, 0.2), ext = bump(t, 0.12, 0.23, 0.36, 0.66), w = bump(t, 0, 0.07, 0.56, 0.78); p.pivot = a.meta.shoulderZ * 0.75; p.pitch += -0.42 * ext + 0.03 * wind; p.y -= 0.03 * g * ext; p.arch += 0.22 * wind - 0.16 * ext; p.neck -= 0.3 * ext; p.head += 0.1 * ext; p.wide = ext; p.earL = p.earR = -1; p.jaw += 0.18 * ext;
    for (const i of [HL, HR]) p.leg(i, w, i & 1 ? 0.02 : -0.02, (0.3 * wind + (i & 1 ? 1.24 : 1.08) * ext) * g, (-0.22 * wind + (i & 1 ? 1.46 : 1.38) * ext) * g, 0.5 * wind + 1.5 * ext, 0.35 * wind);
  },
  call(p, a) { const e = bump(a.t, 0.05, 0.4, 2.3, 3.1), pulse = 0.75 + 0.25 * sin(a.t * 8.5); p.neck += -0.1 * e; p.head = lerp(p.head, 0.44, e); p.jaw += 0.95 * e * pulse; p.lip += 0.35 * e; p.arch -= 0.05 * e; p.earL = p.earR = -0.45 * e; p.lid = max(p.lid, 0.35 * e); p.breath += 0.03 * e * pulse; },
  sniff(p, a) {
    const e = smooth(0, 0.5, a.t), { T, rnd } = a; if (a.kind === 'bear') { p.neck += 0.16 * e + 0.05 * sin(T * 1.6); p.head += (0.42 + 0.06 * sin(T * 9)) * e; p.headYaw += 0.25 * sin(T * 0.9 + rnd) * e; p.lip += 0.2 * e; p.earL = p.earR = 0.8; return; }
    if (a.kind === 'wolf') { p.down = e; p.mouth = a.ground + 0.03 + 0.015 * sin(T * 8); p.head = -0.8 * e; p.headYaw += 0.3 * sin(T * 1.3) * e; p.y -= 0.075 * e; p.pitch -= 0.13 * e; p.tail += 0.1 * e; return; }
    p.neck += 0.34 * e; p.head = lerp(p.head, 0.86 + 0.03 * sin(T * 3), e); p.headYaw += 0.16 * sin(T * 0.8 + rnd * 5) * e; p.lip += (0.85 + 0.15 * sin(T * 2.2)) * e; p.jaw += 0.12 * e; p.lid = max(p.lid, 0.5 * e); p.earL -= 0.3 * e; p.earR -= 0.3 * e;
  },
  /** Somebody's phone at arm's length. k: 0 worn out, 0.5 the best smile a moose can do, 1 startled. */
  selfie(p, a) {
    const k = clamp(a.st.k ?? 0.5), tired = smooth(0.35, 0, k), shock = smooth(0.65, 1, k), smile = 1 - tired - shock; p.neck += 0.06 + 0.1 * shock - 0.16 * tired; p.head += 0.1 - 0.12 * tired; p.headRoll = 0.17 + 0.05 * tired; p.headYaw = a.yaw - 0.05; p.cross = 0.42;
    p.lip += 1.15 * smile + 0.25 * shock; p.jaw += 0.16 * smile + 0.85 * shock + 0.14 * tired; p.jawSide = 0.05 * smile; p.lid = max(0.1 * smile, 0.56 * tired); p.wink = 0.34 * smile + 0.1 * tired; p.wide = shock; p.gazeX = 0; p.gazeY = 0; p.earL = 0.35 * smile + 0.9 * shock - 0.35 * tired; p.earR = -0.3 * smile + 0.45 * shock - 0.75 * tired;
  },
  lie(p, a) {
    const { T, g, rnd, meta } = a; p.level = 0.8; p.y -= meta.belly - 0.05 * g; p.pitch += 0.13; p.roll += 0.05; p.neck += 0.1 + 0.03 * noise2(T * 0.2, rnd); p.head += 0.12; p.bend += 0.12;
    for (const i of [FL, FR]) p.leg(i, 1, i & 1 ? 0.03 * g : -0.03 * g, 0.1 * g, 0.42 * g, 2.1, 2.35); p.leg(HL, 1, -0.1 * g, 0.06 * g, -0.7 * g, -0.5, 0); p.leg(HR, 1, 0.24 * g, 0.06 * g, -0.6 * g, -0.4, 0); chew(p, a, smooth(-0.3, 0.1, noise2(T * 0.08, rnd * 9))); p.lid = max(p.lid, 0.25);
  },
  swim(p, a) {
    const { g, meta } = a, c = a.stroke, beat = sin(c * 2) * 0.012 * g; p.level = 0; p.y = (a.surface > 0 ? a.surface - meta.float : 0) + beat; p.pitch += 0.09; p.neck = (meta.swim?.[0] ?? 0.3) + 0.04 * sin(c * 2 + 1) + (a.st.headPitch || 0) * 0.4; p.head = (meta.swim?.[1] ?? 0.4) + (a.st.headPitch || 0) * 0.4; p.roll += 0.02 * sin(c); p.bend += 0.04 * sin(c); p.earL -= 0.2; p.earR -= 0.2; p.wide = max(p.wide, 0.25);
    for (let i = 0; i < 4; i++) { const q = c + (i === FL || i === HR ? 0 : PI) + (i > 1 ? 0.6 : 0), l = a.rig.L.legLen, low = a.kind === 'bear' && i > 1 ? 0.5 : 1; p.leg(i, 1, 0, (0.3 + 0.16 * sin(q)) * l * low, (-0.1 + 0.34 * cos(q)) * l, 0.45 + 0.4 * sin(q), max(0, 0.5 + 0.6 * sin(q))); }
  },
  rear(p, a) {
    const { t, g, meta } = a, e = bump(t, 0, 0.4, 0.85, 1.42); p.pivot = meta.hipZ; p.pitch += 0.78 * e; p.y -= 0.05 * g * e; p.z -= 0.08 * g * e; p.level = 1 - e; p.arch -= 0.08 * e; p.neck += -0.2 * e; p.head += -0.42 * e; p.jaw += 0.3 * e; p.wide = e; p.earL = p.earR = -0.9 * e; const w = bump(t, 0.02, 0.2, 1.08, 1.42);
    for (const i of [FL, FR]) { const s = sin(t * 13 + i * 2.4); p.leg(i, w, (i & 1 ? 0.02 : -0.02) * g, (0.62 + 0.35 * e + 0.12 * s) * g, (-0.22 * e - 0.16 * s) * g, 0.7, 1.25 + 0.5 * s); }
    p.stand(HL, 0.06 * g, -0.1 * g); p.stand(HR, 0.06 * g, 0.04 * g);
  },
  hit(p, a) { const { t, g, side } = a, e = smooth(0, 0.06, t) * exp(-5.2 * t) * 1.3, w = e * cos(t * 11); p.neck += 0.36 * e; p.head += 0.3 * w; p.neckYaw += 0.5 * w * side; p.headRoll += 0.45 * w * side; p.pitch += 0.05 * e; p.y -= 0.075 * g * e; p.z += 0.12 * g * e; p.roll += 0.1 * w * side; p.lid = max(p.lid, clamp(e * 1.6)); p.jaw += 0.35 * e; p.earL = p.earR = -1; p.stand(FL, 0.06 * g, -0.1 * g); p.stand(HR, 0.05 * g, 0.1 * g); },
  /** The move this game is about: scoop, then the whole neck goes up and the rack goes back. Reads at a glance even frozen. */
  toss(p, a) {
    const { t, g } = a, low = 1 - smooth(0.0, 0.15, t), hi = bump(t, 0.03, 0.2, 0.5, 1.05), over = bump(t, 0.05, 0.22, 0.24, 0.4), fast = smooth(1.5, 4, a.st.speed || 0) * (1 - smooth(0.55, 0.95, t)); p.neck = lerp(p.neck, 0, hi) - 0.55 * low + 0.62 * hi + 0.08 * over; p.head = lerp(p.head, 0, hi) - 0.55 * low + 0.72 * hi + 0.14 * over; p.headRoll = 0.12 * hi * a.side; p.neckYaw += 0.14 * hi * a.side;
    p.pivot = a.meta.hipZ * hi; p.pitch += -0.06 * low + 0.17 * hi; p.y += (-0.06 * low - 0.05 * hi) * g; p.arch += 0.1 * low - 0.14 * hi; p.jaw += 0.42 * hi; p.wide = 1; p.earL = p.earR = -0.8; p.tail += 0.5 * hi; p.level = 1;
    if (fast > 0) { p.leg(FL, fast, -0.1 * g, 0, -0.42 * g, -0.1, 0); p.leg(FR, fast, 0.07 * g, (0.3 * hi) * g, -0.18 * g, 0.5, 0.9 * hi); p.leg(HL, fast, -0.07 * g, 0, 0.12 * g, 0, 0); p.leg(HR, fast, 0.07 * g, 0, 0.44 * g, 0.5, 0); } else { p.stand(FL, 0.09 * g, -0.16 * g); p.stand(FR, 0.09 * g, 0.02 * g); p.stand(HR, 0.06 * g, 0.16 * g); }
  },
  paw(p, a) {
    const { T, t, g } = a, n = Math.floor(t / 2.6), i = n & 1 ? FL : FR, u = (t % 2.6) / 0.86, k = min(2.999, u), c = k % 1, on = smooth(0, 0.12, t % 2.6) * (1 - smooth(2.2, 2.55, t % 2.6)); const reach = c < 0.3 ? smooth(0, 0.3, c) : c < 0.7 ? 1 - 2 * smooth(0.3, 0.7, c) * 0.92 : -0.84 + 0.84 * smooth(0.7, 1, c), y = c < 0.3 ? 0.4 * sin(PI * c / 0.6) * (1 - smooth(0.2, 0.3, c)) + 0.02 : c < 0.7 ? 0 : 0.26 * sin(PI * (c - 0.7) / 0.3);
    p.leg(i, on, (i & 1 ? 0.03 : -0.03) * g, y * g, (-0.42 * reach + 0.03) * g, c < 0.3 ? 0.4 : c < 0.7 ? 0.25 + 0.7 * smooth(0.4, 0.7, c) : 0.9, c < 0.3 ? 0.8 * (1 - c / 0.3) : c < 0.7 ? 0 : 1.2 * sin(PI * (c - 0.7) / 0.3)); p.neck = -0.44 + 0.04 * sin(T * 2.3); p.head = -0.42 + 0.05 * sin(T * 3.1); p.headYaw = 0.22 * sin(T * 1.25) + a.yaw * 0.4; p.headRoll = 0.16 * sin(T * 1.25 + 0.8); p.y -= 0.045 * g; p.pitch -= 0.05; p.x += (i & 1 ? -0.05 : 0.05) * g * on; p.roll += (i & 1 ? 0.03 : -0.03) * on; p.wide = 0.8; p.earL = p.earR = -0.8; p.stand(HL, 0.05 * g, 0.12 * g);
  },
  shake(p, a) { const { t, g } = a, e = bump(t, 0.08, 0.3, 1.15, 1.6), c = t * 29; p.headRoll = 0.62 * e * sin(c); p.neckYaw += 0.1 * e * sin(c - 0.5); p.roll += 0.13 * e * sin(c - 1.3); p.bend += 0.07 * e * sin(c - 1.9); p.neck += -0.16 * e; p.head += 0.05 * e; p.tailSide += 0.7 * e * sin(c - 2.6); p.earL = 0.9 * e * sin(c - 0.9); p.earR = -0.9 * e * sin(c - 0.9); p.lid = max(p.lid, e); p.y -= 0.03 * g * e; for (let i = 0; i < 4; i++) p.stand(i, 0.07 * g, 0); },

  stalk(p, a) { p.y -= 0.15; p.neck = p.neck * 0.5 - 0.6 + (a.st.headPitch || 0) * 0.4; p.head = p.head * 0.5 + 0.24; p.blade += 0.045; p.wide = 0.6; p.earL = p.earR = 0.35 - 1.1 * (a.st.k || 0); p.lip += 0.9 * (a.st.k || 0); p.jaw += 0.12 * (a.st.k || 0); p.tail -= 0.25; p.pitch -= 0.03; },
  lunge(p, a) { const { t } = a, e = smooth(0, 0.12, t), snap = smooth(0.3, 0.38, t); p.level = 0.4; p.pitch += 0.2 * e - 0.22 * snap; p.arch = -0.28 * e; p.neck = 0.08 * e - 0.1 * snap; p.head = 0.2 * e; p.jaw = 1.0 * e * (1 - 0.85 * snap); p.lip = 1; p.earL = p.earR = -1; p.wide = 1; p.tail += 0.5 * e; for (const i of [FL, FR]) p.leg(i, e, 0, 0.32, i & 1 ? -0.4 : -0.3, 0.2, 0.25); for (const i of [HL, HR]) p.leg(i, e, 0, 0.1, i & 1 ? 0.42 : 0.33, 1.15, 0); },
  howl(p, a) { const { T, t } = a, e = smooth(0.1, 0.8, t), v = 0.5 + 0.5 * sin(T * 1.4); A.sit(p, a); p.neck = 0.55 * e; p.head = 1.08 * e + 0.04 * v; p.headYaw *= 0.3; p.jaw = 0.34 * e * (0.7 + 0.3 * v); p.lip = 0; p.earL = p.earR = -0.75 * e; p.lid = max(p.lid, 0.75 * e); p.breath += 0.03 * v * e; },
  sit(p, a) {
    const { T, meta } = a, bear = a.kind === 'bear', l = a.rig.L.legLen; p.pivot = meta.hipZ; p.level = 0.7; const c = meta.sit || [0.62, 0.52]; p.pitch += c[0]; p.y -= c[1] * l; p.z -= 0.06 * l; p.neck += bear ? -0.18 : -0.3; p.head += bear ? -0.05 : 0; p.arch += bear ? 0.22 : 0.06; if (!bear) p.tail += 1.75;
    for (const i of [HL, HR]) p.leg(i, 1, (i & 1 ? 0.1 : -0.1) * l * (bear ? 2 : 0.6), 0, -(bear ? 0.62 : 0.34) * l, bear ? -0.9 : 0, 0); if (bear) for (const i of [FL, FR]) p.leg(i, 1, i & 1 ? -0.07 : 0.07, 0.5 + 0.015 * sin(T * 1.3 + i), 0.13, 0.75, 0); else { p.stand(FL, 0, 0.16 * l); p.stand(FR, 0, 0.16 * l); }
  },
  tumble(p, a) {
    const { T, st, g } = a, air = st.k ?? 1, k = 0.35 + 0.65 * air, l = a.rig.L.legLen; p.level = 0; p.arch = 0.2 * sin(T * 6.1) * k + 0.12; p.bend = 0.3 * sin(T * 5.2 + 1) * k; p.neck = 0.35 * sin(T * 7.3) * k; p.neckYaw = 0.4 * sin(T * 6.3 + 2) * k; p.head = 0.2 * sin(T * 8.1 + 1) * k; p.headYaw = 0; p.jaw = 0.5; p.wide = 1; p.earL = 0.6 * sin(T * 9); p.earR = 0.6 * sin(T * 8); p.tail = 0.5 * sin(T * 7); p.tailSide = 0.6 * sin(T * 6.1);
    for (let i = 0; i < 4; i++) { const s = sin(T * (7.6 + i * 0.7) + i * 1.9), c = cos(T * (6.4 + i * 0.9) + i); p.leg(i, 1, (i & 1 ? 0.05 : -0.05) * (1 + s) * g, (0.24 + 0.16 * s * k) * l, 0.36 * c * k * l, 0.6 + 0.4 * s, 0.5 + 0.4 * c); }
  },

  stand(p, a) {
    const { T, meta, st } = a, l = a.rig.L.legLen, rub = st.rub ? 1 : 0; p.pivot = meta.hipZ; p.level = 0; p.pitch += 1.2 + 0.03 * sin(T * 1.1); p.y += 0.1 * l + rub * 0.05 * sin(T * 7); p.z += 0.12 * l; p.roll += 0.03 * sin(T * 0.9) + rub * 0.09 * sin(T * 3.6); p.arch -= 0.05; p.neck += -0.32 + 0.05 * sin(T * 0.8); p.head += 0.04 + 0.05 * sin(T * 5) * (1 - rub); p.headYaw += 0.2 * sin(T * 0.7) * (1 - rub); p.earL = p.earR = 0.8;
    for (const i of [FL, FR]) p.leg(i, 1, (i & 1 ? 1 : -1) * (0.0 + 0.03 * sin(T * 1.2 + i)), meta.reach + 0.03 * sin(T * 1.7 + i * 2), 0.02, 1.15, 0); p.stand(HL, 0.05, -0.05); p.stand(HR, 0.05, 0.03);
  },
  roar(p, a) { const { T, t } = a, e = smooth(0, 0.18, t), q = 0.88 + 0.12 * sin(T * 21); p.neck += 0.02 * e + 0.05 * sin(T * 2.6); p.head += (0.12 + 0.03 * sin(T * 17)) * e; p.headYaw += 0.12 * sin(T * 2.1) * e; p.headRoll += 0.06 * sin(T * 1.7); p.jaw = e * q; p.lip = e; p.wide = e; p.earL = p.earR = -1; p.y -= 0.03; p.z -= 0.08 * e; p.pitch -= 0.03; p.breath += 0.02 * q; p.stand(FL, 0.06, -0.12); p.stand(FR, 0.06, -0.02); },
  /** The paw goes up beside the head, claws out, where you can see it from the front, and then comes across. */
  swipe(p, a) {
    const k = clamp(a.st.k ?? a.t / 0.9), s = (a.st.side ?? 1) >= 0 ? 1 : -1, i = s > 0 ? FR : FL, up = smooth(0, 0.55, k), go = smooth(0.78, 1, k), e = up * (1 - 0.35 * go); p.pivot = a.meta.hipZ; p.level = 0.5; p.pitch += 0.34 * e; p.y -= 0.03; p.roll += -s * 0.1 * up + s * 0.22 * go; p.yaw += -s * 0.16 * up + s * 0.4 * go; p.neck += -0.05; p.head += 0.1; p.jaw = 0.75 * up; p.lip = up; p.wide = 1; p.earL = p.earR = -1;
    p.leg(i, up, s * lerp(0.4, -0.46, go), lerp(1.12, 0.72, go), lerp(-0.24, -0.66, go), lerp(-0.95, 0.7, go), 0); p.stand(i === FL ? FR : FL, 0.05, -0.08); p.stand(HL, 0.07, 0); p.stand(HR, 0.07, 0.1);
  },
};
A.rest = A.lie; Object.assign(A, BRAWL);

/** Fill p with what this animal should look like right now. */
export function perform(p, a) {
  p.clear(); const r = a.rig, stand = 1 - r.moving, act = a.action; idle(p, a, stand); GAITS[a.family](p, a, r); const al = a.alert;
  p.neck += 0.24 * al * a.proud; p.head += 0.1 * al * a.proud; p.wide = 0.35 * al; const e = al > 0.35 ? 1 : 0; p.earL += lerp(a.earL, 1, e); p.earR += lerp(a.earR, 1, e);
  const turn = clamp(r.turn, -2.5, 2.5), lean = clamp(turn * r.v * 0.022, -0.16, 0.16); p.bend += clamp(turn * 0.16, -0.24, 0.24) * a.supple; p.roll += lean; p.neckYaw += clamp(turn * 0.12, -0.25, 0.25);
  p.headYaw += a.yaw; p.neck += a.pitch * 0.42; p.head += a.pitch * 0.62; A[act]?.(p, a); if (act !== 'selfie') p.lid = max(p.lid, a.blink); if (a.st.shut) { p.lid = max(p.lid * (1 - a.st.peek), a.st.shut * (1 - a.st.peek)); p.wink = max(p.wink, a.st.shut * a.st.peek); p.gazeX += 0.9 * a.st.glance; } p.gazeX += a.lookX; p.gazeY += a.lookY;
}
export const knows = (act) => act in A;
