// What a moose looks like when a fight is not going his way. More actions in the manner of acts.js, which lists them as its own.
// A loop is a state, a joke is a stop: most of these do one thing, once, and are otherwise dead still. k is set by whoever runs the scene.
import { clamp, lerp, smooth } from '../../core/math.js';

const { sin, cos, PI, max, min, abs } = Math, FL = 0, FR = 1, HL = 2, HR = 3;
const bump = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

export const TIMING = {
  plough: { in: 0.14 }, dizzy: { in: 0.25 }, flat: { in: 0.2 }, seat: { in: 0.1 }, cower: { in: 0.12 }, primp: { in: 0.25 }, gaze: { in: 0.6 }, puff: { in: 0.3 }, gloat: { in: 0.4 }, wobble: { len: 1.3, in: 0.1 }, take: { in: 0.07 },
  hide: { in: 0.12 }, hiding: { in: 0.1 }, mirror: { in: 0.14 }, leaf: { in: 0.3 }, statue: { in: 0.1 }, paddle: { in: 0.2 }, stunned: { in: 0.06 }, glide: { in: 0.14 },
};
/** All four legs where they are when he stands, whatever is (not) under them. */
const hang = (p, w = 1, y = 0) => { for (let i = 0; i < 4; i++) p.leg(i, w, 0, y, 0, 0, 0); };

export const BRAWL = {
  /** Missed, tripped, stopped with his antlers in the ground. k = how hard he is pulling right now. */
  plough(p, a) {
    const { t, g } = a, l = a.rig.L.legLen, e = smooth(0, 0.13, t), pull = clamp(a.st.k || 0), lift = bump(t, 0.08, 0.24, 0.3, 0.52); p.level = 0.6; p.pivot = a.meta.hipZ; p.pitch += (-0.47 + 0.13 * pull) * e; p.y += -0.02 * g * e; p.z += (-0.1 + 0.1 * pull) * g * e; p.arch += (0.1 + 0.16 * pull) * e;
    p.neck = (-0.3 + 0.24 * pull) * e; p.head = (-0.72 - 0.16 * pull) * e; p.headRoll = (0.1 + 0.05 * sin(t * 47) * pull) * e; p.headYaw = 0; p.neckYaw = 0; p.jaw += (0.28 - 0.2 * pull) * e; p.jawSide += 0.14 * e; p.lip += (0.7 + 0.3 * pull) * e; p.lid = max(p.lid, pull * 1.1); p.wide = 0.9 * (1 - pull); p.cross = 0.75 * e * (1 - pull); p.earL = -0.7; p.earR = -0.9 * pull + 0.2; p.tail += (0.7 + 0.9 * bump(t, 0.5, 0.58, 0.66, 0.8)) * e; p.tailSide += 0.6 * bump(t, 0.5, 0.58, 0.66, 0.8);
    for (const i of [FL, FR]) p.leg(i, e, (i & 1 ? 0.13 : -0.13) * g, 0.03 * g, ((i & 1 ? 0.3 : 0.42) - 0.12 * pull) * l, 1.5, 1.9); for (const i of [HL, HR]) p.leg(i, e, (i & 1 ? 0.12 : -0.12) * g, 0.3 * lift * g, (0.12 + 0.12 * lift + 0.16 * pull) * g, 0.5 * lift, 0.35 * lift);
  },
  /** Out of points. One antler left, and it is much too heavy: the head sinks to that side, he jerks it straight, it sinks again. */
  dizzy(p, a) {
    const { T, t, g } = a, e = smooth(0, 0.4, t), c = (t % 1.4) / 1.4, tip = smooth(0, 0.52, c) * (1 - smooth(0.7, 0.8, c)), side = a.st.side || 1; p.roll += (0.05 * tip - 0.02) * side * e; p.y -= 0.07 * g * e; p.x += 0.05 * g * tip * side * e; p.bend += 0.06 * tip * side * e;
    p.neck += (-0.24 - 0.1 * tip) * e; p.neckYaw += 0.14 * tip * side * e; p.head += 0.02 * e; p.headRoll += 0.62 * tip * side * e; p.jaw += 0.26 * e; p.jawSide += 0.14 * side * e; p.lip += 0.75 * e; p.cross = 0.85 * e; p.lid = max(p.lid, 0.3 * tip); p.earL = lerp(-0.8, 0.9, side > 0 ? 1 : 0); p.earR = lerp(0.9, -0.8, side > 0 ? 1 : 0); p.breath += 0.03 * sin(T * 3);
    p.stand(FL, 0.17 * g, -0.12 * g); p.stand(FR, 0.17 * g, 0.06 * g); p.stand(HL, 0.13 * g, 0.12 * g); p.stand(HR, 0.13 * g, -0.02 * g);
  },
  /** He has noticed what you are winding up for. k 0..1: straight, a look to the left, a look to the right, and then at you. */
  stunned(p, a) {
    const { g } = a, k = clamp(a.st.k ?? 1), left = bump(k, 0.3, 0.4, 0.5, 0.58), right = bump(k, 0.58, 0.66, 0.76, 0.86); p.y -= 0.07 * g; p.neck += 0.06; p.head += 0.04; p.headYaw = 0.75 * (left - right); p.neckYaw += 0.3 * (left - right); p.headRoll = 0; p.wide = 0.5 + 0.5 * smooth(0.2, 1, k); p.jaw += 0.1 + 0.2 * smooth(0.85, 1, k); p.lip += 0.2; p.earL = lerp(0.9, -1, smooth(0.86, 0.92, k)); p.earR = lerp(0.9, -1, smooth(0.94, 1, k));
    p.stand(FL, 0.17 * g, -0.12 * g); p.stand(FR, 0.17 * g, 0.06 * g); p.stand(HL, 0.13 * g, 0.12 * g); p.stand(HR, 0.13 * g, -0.02 * g);
  },
  /** On his back, four legs pointing where they were pointing before. One of them has something to add. */
  flat(p, a) {
    const { t, g } = a, l = a.rig.L.legLen, kick = bump(t, 1.5, 1.54, 1.6, 1.8), stiff = smooth(0, 0.2, t); p.level = 0; p.arch = 0.06; p.neck = 0.2; p.head = 0.3; p.neckYaw = 0.1; p.headRoll = 0.12; p.headYaw = 0; p.jaw = 0.4 * (1 - smooth(2, 2.3, t)) + 0.08; p.jawSide = 0.16; p.lip = 0.8; p.cross = 1 - smooth(2, 2.2, t); p.lid = 0.1; p.wide = 0.6; p.earL = lerp(-0.9, 0.7, smooth(2.1, 2.2, t)); p.earR = lerp(-0.7, 0.6, smooth(2.5, 2.6, t)); p.tail = 0.3;
    for (let i = 0; i < 4; i++) { const k = i === HR ? kick : 0; p.leg(i, 1, (i & 1 ? 0.1 : -0.1) * g, (0.06 + 0.34 * k) * l * stiff, (i < 2 ? -0.12 : 0.1) * g + 0.2 * k * l, (i < 2 ? 0.7 : 0.4) + 0.4 * k, 0.9 * k); }
  },
  /** Shoved off his feet and onto his behind, front legs out, extremely surprised. */
  seat(p, a) {
    const { t, g, meta } = a, l = a.rig.L.legLen, e = smooth(0, 0.12, t); p.pivot = meta.hipZ; p.level = 0.5; p.pitch += 0.56 * e; p.y -= 0.58 * l * e; p.arch += 0.14 * e; p.neck += -0.34 * e; p.head += -0.08 * e; p.wide = 1; p.jaw += 0.3 * e; p.lip += 0.3 * e; p.cross = 0.3 * e * (1 - smooth(0.5, 0.7, t)); p.earL = 0.9; p.earR = 0.7; p.tail += 0.8 * e;
    for (const i of [HL, HR]) p.leg(i, e, (i & 1 ? 0.3 : -0.3) * g, 0.1 * l, -0.78 * l, -0.7, 0.2); for (const i of [FL, FR]) p.leg(i, e, (i & 1 ? 0.12 : -0.12) * g, 0.2 * l, -0.16 * l, 0.5, 0.35);
  },
  /** Not the horns. Eyes shut, one hoof up, as if that were a wall. After a second he checks. */
  cower(p, a) {
    const { T, t, g } = a, e = smooth(0, 0.14, t), peek = bump(t, 1, 1.35, 1.75, 1.85), shiver = sin(T * 41) * 0.012 * e * (1 - peek); p.y -= 0.24 * g * e; p.z += 0.16 * g * e; p.pitch += 0.05 * e; p.roll += 0.05 * e + shiver; p.arch += 0.2 * e; p.neck += -0.22 * e + shiver; p.neckYaw += 0.42 * e; p.head += -0.1 * e; p.headYaw = (0.42 - 0.3 * peek) * e; p.headRoll += 0.3 * e; p.lid = max(p.lid, 0.98 * e * (1 - peek)); p.wink = peek; p.earL = -1 + 1.6 * peek; p.earR = -1; p.jaw += 0.1 * e + shiver * 3; p.lip += 0.9 * e; p.tail -= 0.5 * e;
    p.leg(FR, e, 0.02 * g, (0.68 - 0.2 * peek) * g, -0.42 * g, -0.7, 0.5); p.stand(FL, 0.04 * g, 0.12 * g); p.stand(HL, 0.1 * g, -0.12 * g); p.stand(HR, 0.1 * g, -0.02 * g);
  },
  /** Are they still even? Left. Right. Left again. You. */
  primp(p, a) {
    const { t, g } = a, e = smooth(0, 0.2, t), c = t % 2.1, turn = c < 0.5 ? smooth(0, 0.09, c) : c < 0.95 ? 1 - 2 * smooth(0.5, 0.6, c) : c < 1.3 ? -1 + 2 * smooth(0.95, 1.05, c) : 1 - smooth(1.3, 1.4, c); p.neck += 0.2 * e; p.head += 0.18 * e * abs(turn); p.headYaw = 0.8 * turn * e; p.neckYaw += 0.2 * turn * e; p.headRoll += -0.24 * turn * e; p.lid = max(p.lid, 0.4 * e); p.lip += 0.5 * e; p.gazeY = 0.35 * e * abs(turn); p.earL = 0.3 * e; p.earR = 0.3 * e; p.stand(FL, 0, -0.2 * g); p.stand(FR, 0, 0.1 * g); p.tail += 0.3 * e;
  },
  /** The horizon. She used to like the horizon. */
  gaze(p, a) { const { T, t } = a, e = smooth(0, 0.6, t); p.neck += 0.3 * e; p.neckYaw += 0.55 * e * a.side; p.head += 0.08 * e; p.headYaw = 0.55 * e * a.side; p.headRoll = 0; p.lid = max(p.lid, 0.34 * e); p.gazeY = 0.1; p.earL = 0.15; p.earR = 0.05; p.breath += 0.02 * sin(T * 1.1); p.jaw = 0; p.tail -= 0.2; },
  /** Sat down. It is a hill, more or less. */
  puff(p, a) {
    BRAWL.seat(p, a); const { T, t } = a, e = smooth(0, 0.4, t), c = T * 8.5; p.wide = 0; p.cross = 0; p.neck += (-0.1 + 0.05 * sin(c)) * e; p.head += 0.12 * e; p.headRoll = 0; p.jaw += (0.34 + 0.2 * sin(c)) * e; p.lip += 0.6 * e; p.breath += 0.07 * sin(c) * e; p.lid = max(p.lid, 0.46 * e); p.earL = -0.4; p.earR = -0.6;
  },
  /** Won. Chest out, chin up, one hoof forward for the photographer. */
  gloat(p, a) { const { T, t, g } = a, e = smooth(0, 0.4, t), n = sin(T * 5.2) * bump(t % 3.2, 0.8, 1, 1.9, 2.1); p.neck += 0.26 * e; p.head += (0.2 + 0.09 * n) * e; p.headRoll += 0.12 * sin(T * 1.2) * e; p.lid = max(p.lid, 0.44 * e); p.lip += 0.8 * e; p.jaw += 0.12 * e + 0.12 * max(0, n); p.earL = 0.4; p.earR = 0.4; p.arch -= 0.08 * e; p.leg(FL, e * smooth(0.2, 0.6, t), -0.02 * g, 0.34 * g, -0.34 * g, 0.3, 0.9); p.stand(HL, 0.06 * g, 0.16 * g); p.tail += 0.5 * e; },
  /** Struck, still up. Legs go four ways, then come back. */
  wobble(p, a) {
    const { t, g, side } = a, e = bump(t, 0, 0.1, 0.35, 1.2), c = t * 13; p.y -= 0.16 * g * e; p.roll += 0.2 * e * sin(c) * side; p.neck += -0.1 * e; p.neckYaw += 0.5 * e * sin(c - 0.6) * side; p.headRoll += 0.6 * e * sin(c - 0.9) * side; p.head += 0.24 * e; p.jaw += 0.5 * e; p.lip += e; p.cross = min(1, e * 1.4); p.wide = 0.6 * e; p.earL = -0.8 * e; p.earR = 0.8 * e; for (let i = 0; i < 4; i++) p.stand(i, 0.24 * g * e, (i < 2 ? -0.16 : 0.16) * g * e); p.lid = clamp(0.2 * e);
  },
  /** Looks at whoever holds the mouse. One slow blink. */
  take(p, a) { const { t } = a, blink = bump(t, 0.5, 0.66, 0.74, 0.95); p.neck += 0.08; p.head += 0.03; p.headRoll = 0; p.earL = p.earR = 0.8; p.wide = 0.25; p.jaw = 0; p.lip = 0; p.lid = max(p.lid, blink); },

  // ---------- in the air, and afterwards ----------
  /** Kevin. If he cannot see it, it is not happening. */
  hide(p, a) {
    const { T, g } = a, l = a.rig.L.legLen, s = sin(T * 38) * 0.01; p.level = 0; p.arch = 0.3; p.neck = -0.52 + s; p.head = -0.72; p.neckYaw = p.headYaw = 0; p.headRoll = 0.08; p.lid = 1; p.lip = 0.9; p.jaw = 0.08; p.earL = p.earR = -1; p.tail = -0.6; p.leg(FL, 1, 0.13 * g, 1.24 * g, -0.98 * g, -1.2, 0.9); p.leg(FR, 1, -0.13 * g, 1.2 * g, -1.02 * g, -1.2, 0.9); for (const i of [HL, HR]) p.leg(i, 1, (i & 1 ? 0.04 : -0.04) * g, 0.42 * l, -0.12 * l, 0.8, 0.9);
  },
  /** Still hiding, now on his back. Then a hoof sinks, and one eye asks whether it is over. */
  hiding(p, a) { BRAWL.hide(p, a); const { t, g } = a, peek = smooth(1.75, 2.15, t), out = smooth(2.9, 3.1, t); p.leg(FR, 1, (-0.13 + 0.22 * peek) * g, (1.2 - 0.6 * peek) * g, (-1.02 + 0.5 * peek) * g, -1.2 + 0.8 * peek, 0.9); p.lid = 1 - peek; p.wink = peek * (1 - out); p.head = -0.72 + 0.62 * peek; p.neck = -0.52 + 0.42 * peek; p.earR = -1 + 1.7 * peek; p.earL = -1 + 1.6 * out; },
  /** Lars. Even up here somebody might be looking. */
  mirror(p, a) { const { t, g } = a, l = a.rig.L.legLen, s = t < 0.35 ? 1 : t < 0.7 ? -1 : 1; p.level = 0; p.neck = 0.25; p.head = 0.18; p.headYaw = 0.75 * s; p.neckYaw = 0.2 * s; p.headRoll = -0.2 * s; p.gazeY = 0.35; p.lid = 0.35; p.lip = 0.5; p.earL = p.earR = 0.3; p.tail = 0.5; p.leg(FL, 1, 0, 0.34 * l, -0.3 * l, 0.5, 0.9); p.leg(FR, 1, 0, 0.12 * l, 0.1 * l, 0.2, 0.2); p.leg(HL, 1, 0, 0.08 * l, 0.34 * l, 0.2, 0.1); p.leg(HR, 1, 0, 0.2 * l, -0.1 * l, 0.5, 0.5); p.arch = -0.05 * g; },
  /** The Widower. Things happen, and then they have happened. */
  leaf(p, a) { const { g } = a, l = a.rig.L.legLen; p.level = 0; p.arch = 0.08; p.neck = 0.1; p.head = 0.2; p.neckYaw = p.headYaw = p.headRoll = 0; p.lid = 0.3; p.jaw = 0; p.lip = 0; p.earL = 0.1; p.earR = 0; p.tail = 0; for (const i of [FL, FR]) p.leg(i, 1, (i & 1 ? -0.05 : 0.05) * g, 0.42 * l, -0.06 * l, 1.1, 1.6); for (const i of [HL, HR]) p.leg(i, 1, (i & 1 ? -0.04 : 0.04) * g, 0.4 * l, -0.12 * l, 0.8, 0.9); },
  /** Old Ironrack. Something is different. He will get to it. */
  /** A flying squirrel with four knees too many. The best day of his life. */
  glide(p, a) {
    const { T, g } = a, l = a.rig.L.legLen, f = 0.05 * sin(T * 23); p.level = 0; p.arch = -0.16 + 0.03 * sin(T * 9); p.bend = 0.05 * sin(T * 4); p.neck = 0.42; p.head = 0.2; p.neckYaw = p.headYaw = 0; p.headRoll = 0.1 * sin(T * 3.4); p.jaw = 0.5; p.lip = 0.5; p.wide = 1; p.lid = 0; p.earL = p.earR = -0.9 + f * 3; p.tail = 1.1; p.tailSide = 0.5 * sin(T * 17);
    for (const i of [FL, FR]) p.leg(i, 1, (i & 1 ? 0.34 : -0.34) * g, (0.42 + f) * l, -0.5 * l, 0.1, 0.5); for (const i of [HL, HR]) p.leg(i, 1, (i & 1 ? 0.3 : -0.3) * g, (0.4 - f) * l, 0.52 * l, 0.1, 0.2);
  },
  statue(p, a) { p.level = 0; p.arch = p.bend = p.roll = 0; p.neck = 0.08; p.head = 0; p.neckYaw = p.headYaw = p.headRoll = 0; p.lid = 0.18; p.jaw = p.lip = 0; p.earL = p.earR = 0.2; p.tail = 0; hang(p); void a; },
  /** Steve swims. It has always worked before. */
  paddle(p, a) { const { T } = a, l = a.rig.L.legLen, c = T * 5.2; p.level = 0; p.pitch += 0.09; p.neck = 0.34 + 0.05 * sin(c * 2); p.head = 0.4; p.neckYaw = p.headYaw = 0; p.roll += 0.03 * sin(c); p.lid = 0.3; p.earL = p.earR = -0.2; for (let i = 0; i < 4; i++) { const q = c + (i === FL || i === HR ? 0 : PI) + (i > 1 ? 0.6 : 0); p.leg(i, 1, 0, (0.3 + 0.16 * sin(q)) * l, (-0.1 + 0.34 * cos(q)) * l, 0.45 + 0.4 * sin(q), max(0, 0.5 + 0.6 * sin(q))); } },
};
