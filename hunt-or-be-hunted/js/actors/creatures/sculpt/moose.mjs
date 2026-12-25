// The moose family. One description, three animals: bull, cow and calf differ in joints, silhouettes and paint.
// Metres, facing -Z, right side is +X. Everything is measured on the skin; the coat adds one to six centimetres on top.
import { Sculpt } from '../../../../tools/sdf.mjs';
import { clamp, mix, step, add, dot, lerp3, norm, frame, loft, limb, along, noise, fbm } from './kit.mjs';
import { eye, ear, spike, MAT } from './bits.mjs';

// Head sections along the skull axis: [u, centre, up, down, half width, exp top, exp bottom]. The muzzle ends blunt and square.
const SKULL = [
  [-0.085, 0, 0.03, 0.04, 0.04], [-0.05, 0, 0.075, 0.1, 0.085, 2.2], [0, 0, 0.094, 0.12, 0.104, 2.4], [0.065, 0, 0.099, 0.125, 0.107, 2.7], [0.14, 0, 0.095, 0.12, 0.099, 2.7], [0.2, 0, 0.087, 0.11, 0.089, 2.6], [0.28, 0, 0.078, 0.098, 0.079, 2.5], [0.37, 0, 0.074, 0.084, 0.073, 2.4],
  [0.45, 0, 0.078, 0.076, 0.073, 2.5, 2.2], [0.53, 0, 0.086, 0.082, 0.081, 2.8, 2.5], [0.6, 0, 0.088, 0.108, 0.092, 3.2, 3], [0.655, -0.002, 0.08, 0.13, 0.098, 3.4, 3.2], [0.69, -0.008, 0.066, 0.133, 0.096, 3.4, 3.2], [0.715, -0.02, 0.044, 0.118, 0.084, 3, 3], [0.73, -0.035, 0.02, 0.085, 0.06, 2.6, 2.6], [0.737, -0.05, 0.006, 0.04, 0.03]];
const CHEEK = [[0.01, -0.1, 0.04, 0.03, 0.03], [0.055, -0.105, 0.06, 0.08, 0.072], [0.13, -0.108, 0.07, 0.09, 0.078], [0.23, -0.104, 0.066, 0.076, 0.07], [0.33, -0.098, 0.056, 0.06, 0.061], [0.41, -0.096, 0.045, 0.05, 0.054], [0.455, -0.096, 0.03, 0.04, 0.045], [0.48, -0.097, 0.01, 0.015, 0.02]];
const CHIN = [[0.3, -0.106, 0.008, 0.02, 0.02], [0.35, -0.106, 0.016, 0.042, 0.044], [0.43, -0.107, 0.02, 0.046, 0.05, 2.3, 2.2], [0.5, -0.11, 0.022, 0.05, 0.054, 2.5, 2.3], [0.56, -0.113, 0.024, 0.052, 0.058, 2.8, 2.4], [0.605, -0.117, 0.02, 0.047, 0.056, 2.8, 2.4], [0.635, -0.122, 0.012, 0.032, 0.044], [0.65, -0.127, 0.004, 0.012, 0.02]];
/** The mouth is sculpted open by AJAR radians about HINGE (u, v), so that it has an inside; the rig shuts it. */
const HINGE = [0.07, -0.06], AJAR = 0.2;
/** The nostril: a drooping comma cut into the side of the muzzle. [back from the nose, up, out, radius] */
const NOSTRIL = [[0.024, 0.012, 0.066, 0.012], [0.038, 0.01, 0.09, 0.0205], [0.068, -0.004, 0.106, 0.018], [0.104, -0.03, 0.109, 0.007]];
const outsideNostril = (p) => { let d = 9; for (let i = 1; i < NOSTRIL.length; i++) { const A = NOSTRIL[i - 1], B = NOSTRIL[i], e = add(B, A, -1), t = clamp(dot(add(p, A, -1), e) / dot(e, e)); d = Math.min(d, Math.hypot(...add(p, lerp3(A, B, t), -1)) - mix(A[3], B[3], t)); } return d; };
/** Rescale sections: overall k, width factor kw, and an optional remap of u. */
const scaled = (st, k, kw = 1, ku = (u) => u, kv = 1) => st.map(([u, c, a, b, w, p, q]) => [ku(u) * k, c * k * kv, a * k * kv, b * k * kv, w * k * kw, p, q]);

const BULL = {
  fore: { scap: [0.085, 1.86, -0.40], shoulder: [0.2, 1.3, -0.655], elbow: [0.2, 1.115, -0.375], carpus: [0.17, 0.61, -0.455], fetlock: [0.163, 0.165, -0.478], hoof: [0.165, 0, -0.54] },
  hind: { hip: [0.15, 1.47, 0.64], stifle: [0.212, 1.105, 0.44], hock: [0.158, 0.73, 0.85], fetlock: [0.155, 0.165, 0.74], hoof: [0.157, 0, 0.678] },
  g: 1, leg: 1,
  // torso along +z: [z, centre y, up, down, half width, exp top, exp bottom]
  torso: [
    [-0.93, 1.42, 0.03, 0.05, 0.04], [-0.885, 1.43, 0.16, 0.165, 0.125], [-0.79, 1.45, 0.33, 0.315, 0.2], [-0.66, 1.46, 0.475, 0.39, 0.24, 1.7], [-0.5, 1.46, 0.54, 0.42, 0.262, 1.55], [-0.36, 1.45, 0.545, 0.425, 0.282, 1.55],
    [-0.18, 1.43, 0.5, 0.415, 0.3, 1.65], [0.04, 1.41, 0.425, 0.385, 0.312, 1.8], [0.25, 1.41, 0.36, 0.335, 0.308, 1.95], [0.43, 1.43, 0.315, 0.28, 0.288, 2], [0.6, 1.45, 0.29, 0.25, 0.276, 2], [0.74, 1.45, 0.245, 0.215, 0.245], [0.85, 1.43, 0.17, 0.165, 0.18], [0.92, 1.41, 0.05, 0.06, 0.06]],
  neckAt: { o: [0, 1.55, -0.55], dir: [0, 0.328, -0.945] },
  neck: [[-0.34, -0.04, 0.05, 0.06, 0.04], [-0.2, -0.02, 0.24, 0.26, 0.14], [0.02, 0, 0.34, 0.4, 0.195, 1.8], [0.16, 0, 0.32, 0.39, 0.195, 1.8], [0.32, 0, 0.255, 0.335, 0.18, 1.8], [0.48, 0, 0.196, 0.275, 0.16, 1.9], [0.62, 0, 0.15, 0.22, 0.142], [0.74, 0, 0.115, 0.178, 0.122], [0.82, 0, 0.05, 0.08, 0.06]],
  head: { o: [0, 1.85, -1.29], tilt: 0.576, k: 1 },
  skull: SKULL, cheek: CHEEK, chin: CHIN,
  bell: { top: [0, 1.62, -1.235], pts: [[1.655, -1.22, 0.115], [1.56, -1.25, 0.09], [1.47, -1.262, 0.058], [1.385, -1.262, 0.036], [1.31, -1.257, 0.012]] },
  eye: { u: 0.2, v: 0.036, w: 0.1, r: 0.0215 },
};
const COW = {
  ...BULL, g: 0.92, leg: 0.95,
  fore: { scap: [0.08, 1.69, -0.38], shoulder: [0.182, 1.2, -0.62], elbow: [0.182, 1.03, -0.355], carpus: [0.155, 0.575, -0.43], fetlock: [0.148, 0.157, -0.45], hoof: [0.15, 0, -0.515] },
  hind: { hip: [0.145, 1.4, 0.68], stifle: [0.2, 1.045, 0.475], hock: [0.148, 0.69, 0.875], fetlock: [0.144, 0.157, 0.765], hoof: [0.146, 0, 0.7] },
  torso: [
    [-0.87, 1.33, 0.03, 0.05, 0.04], [-0.82, 1.34, 0.14, 0.15, 0.11], [-0.73, 1.36, 0.27, 0.29, 0.175], [-0.6, 1.37, 0.385, 0.375, 0.212, 1.75], [-0.46, 1.37, 0.425, 0.405, 0.236, 1.65], [-0.33, 1.36, 0.42, 0.415, 0.258, 1.65],
    [-0.16, 1.345, 0.39, 0.42, 0.29, 1.8], [0.05, 1.33, 0.35, 0.415, 0.318, 1.9], [0.27, 1.33, 0.32, 0.39, 0.322, 2], [0.46, 1.345, 0.293, 0.335, 0.297, 2], [0.63, 1.36, 0.27, 0.27, 0.272, 2], [0.78, 1.36, 0.23, 0.215, 0.24], [0.9, 1.34, 0.155, 0.16, 0.17], [0.965, 1.32, 0.05, 0.06, 0.06]],
  neckAt: { o: [0, 1.45, -0.52], dir: [0, 0.36, -0.933] },
  neck: [[-0.3, -0.03, 0.05, 0.06, 0.04], [-0.17, -0.02, 0.18, 0.22, 0.11], [0.02, 0, 0.265, 0.36, 0.152, 1.9], [0.12, 0, 0.255, 0.345, 0.152, 1.9], [0.3, 0, 0.19, 0.26, 0.128, 1.9], [0.46, 0, 0.14, 0.19, 0.11, 2], [0.6, 0, 0.115, 0.152, 0.1], [0.71, 0, 0.1, 0.13, 0.092], [0.79, 0, 0.045, 0.07, 0.05]],
  head: { o: [0, 1.735, -1.215], tilt: 0.56, k: 0.93 },
  skull: scaled(SKULL, 0.93, 0.9), cheek: scaled(CHEEK, 0.93, 0.9), chin: scaled(CHIN, 0.93, 0.9),
  bell: { top: [0, 1.545, -1.165], pts: [[1.565, -1.15, 0.07], [1.5, -1.172, 0.05], [1.44, -1.18, 0.028], [1.385, -1.178, 0.009]] },
  eye: { u: 0.2 * 0.93, v: 0.035 * 0.93, w: 0.084, r: 0.0205 },
};
const SHORT = (u) => (u < 0.2 ? u * 1.1 : 0.22 + (u - 0.2) * 0.76);      // a calf has the forehead of an adult and three quarters of the face
const CALF = {
  g: 0.52, leg: 0.68,
  fore: { scap: [0.05, 0.985, -0.2], shoulder: [0.098, 0.76, -0.315], elbow: [0.1, 0.665, -0.18], carpus: [0.092, 0.375, -0.225], fetlock: [0.088, 0.105, -0.235], hoof: [0.09, 0, -0.278] },
  hind: { hip: [0.08, 0.86, 0.35], stifle: [0.112, 0.67, 0.245], hock: [0.088, 0.445, 0.445], fetlock: [0.085, 0.105, 0.39], hoof: [0.087, 0, 0.35] },
  torso: [
    [-0.44, 0.83, 0.02, 0.03, 0.025], [-0.41, 0.835, 0.085, 0.085, 0.066], [-0.36, 0.84, 0.145, 0.15, 0.1], [-0.28, 0.845, 0.185, 0.19, 0.12, 1.85], [-0.19, 0.845, 0.198, 0.198, 0.13, 1.8], [-0.08, 0.84, 0.186, 0.195, 0.138, 1.85],
    [0.05, 0.835, 0.17, 0.182, 0.142, 1.9], [0.17, 0.84, 0.16, 0.16, 0.137, 2], [0.28, 0.85, 0.152, 0.138, 0.129, 2], [0.38, 0.85, 0.133, 0.12, 0.118], [0.46, 0.84, 0.095, 0.09, 0.085], [0.5, 0.835, 0.03, 0.035, 0.03]],
  neckAt: { o: [0, 0.9, -0.27], dir: [0, 0.55, -0.835] },
  neck: [[-0.17, -0.02, 0.02, 0.03, 0.02], [-0.09, -0.01, 0.08, 0.1, 0.055], [0.0, 0, 0.11, 0.158, 0.078], [0.06, 0, 0.106, 0.146, 0.075], [0.16, 0, 0.078, 0.098, 0.06], [0.26, 0, 0.066, 0.078, 0.053], [0.35, 0, 0.06, 0.072, 0.05], [0.4, 0, 0.03, 0.04, 0.03]],
  head: { o: [0, 1.125, -0.585], tilt: 0.52, k: 0.5 },
  skull: scaled(SKULL, 0.5, 1.02, SHORT, 1.04), cheek: scaled(CHEEK, 0.5, 1.02, SHORT, 0.95), chin: scaled(CHIN, 0.5, 1.02, SHORT, 0.95),
  eye: { u: 0.22 * 0.5, v: 0.034 * 0.5, w: 0.0525, r: 0.0165 },
};

export function sculptMoose(kind) {
  const C = { bull: BULL, cow: COW, calf: CALF }[kind], s = new Sculpt(), { fore: A, hind: B, g } = C, L = C.leg, hk = C.head.k, calf = kind === 'calf', bull = kind === 'bull';
  const H = frame(C.head.o, [0, -Math.sin(C.head.tilt), -Math.cos(C.head.tilt)]), J = frame(H.at(HINGE[0] * hk, HINGE[1] * hk), H.dir(Math.cos(AJAR), -Math.sin(AJAR))), NK = frame(C.neckAt.o, C.neckAt.dir), T = frame([0, 0, 0], [0, 0, 1]);
  const zc = A.elbow[2] + 0.12 * g, zh = B.stifle[2] + 0.02;

  // ---------- skeleton ----------
  const topAt = (z, y) => [0, y, z];
  s.bone('hips', null, topAt(B.hip[2] - 0.05 * g, B.hip[1] + 0.05 * g)); s.bone('loin', 'hips', topAt(mix(B.hip[2], A.scap[2], 0.42), B.hip[1] + 0.1 * g)); s.bone('chest', 'loin', topAt(mix(B.hip[2], A.scap[2], 0.72), B.hip[1] + 0.12 * g));
  const nl = C.neck.at(-1)[0]; s.bone('neck1', 'chest', NK.at(0.02 * g, 0.05 * g)); s.bone('neck2', 'neck1', NK.at(nl * 0.5, 0.02 * g)); s.bone('head', 'neck2', H.at(-0.015 * hk, -0.01 * hk)); s.bone('jaw', 'head', J.o); s.bone('lip', 'head', H.at(C.skull.at(-1)[0] - 0.19 * hk, 0.02 * hk));
  if (C.bell) s.bone('bell', 'head', C.bell.top); s.bone('tail', 'hips', [0, C.torso.at(-2)[1] + C.torso.at(-2)[2] * 0.72, C.torso.at(-1)[0] - 0.035 * g]);
  s.bonePair('ear', 'head', H.at(0.002 * hk, 0.066 * hk, 0.1 * hk)); s.bonePair('eye', 'head', H.at(C.eye.u, C.eye.v, C.eye.w)); s.bonePair('lid', 'head', H.at(C.eye.u, C.eye.v, C.eye.w));
  s.bonePair('scap', 'chest', A.scap); s.bonePair('hum', 'scap', A.shoulder); s.bonePair('rad', 'hum', A.elbow); s.bonePair('mc', 'rad', A.carpus); s.bonePair('toe', 'mc', A.fetlock);
  s.bonePair('fem', 'hips', B.hip); s.bonePair('tib', 'fem', B.stifle); s.bonePair('mt', 'tib', B.hock); s.bonePair('htoe', 'mt', B.fetlock);

  // ---------- torso, neck ----------
  const spine = along((x, y, z) => -z, ['chest', 'loin', 'hips'], [-mix(B.hip[2], A.scap[2], 0.62), -mix(B.hip[2], A.scap[2], 0.24)], [0.22 * g, 0.2 * g]);
  loft(s, T, C.torso, { bone: spine, k: 0.1 * g, tag: 'body', skin: 0.07 * g });
  const nk = along((x, y, z) => -NK.to(x, y, z)[0], ['chest', 'neck1', 'neck2', 'head'], [-0.03 * g, -nl * 0.47, -nl * 0.93], [0.12 * g, 0.11 * g, 0.045 * g]);
  loft(s, NK, C.neck, { bone: nk, k: 0.12 * g, tag: 'neck', skin: 0.06 * g });

  // ---------- shoulder and forelimb ----------
  const M = { mirror: true }, mid = lerp3(A.scap, A.shoulder, 0.5), fw = limb(['rad', 'mc', 'toe'].map((n) => n + 'R'), [A.carpus[1], A.fetlock[1] - 0.005], [0.045 * L, 0.03 * L]);
  s.cone(add(A.scap, [0.035 * g, -0.05 * g, 0]), add(A.shoulder, [0.0, 0.03 * g, 0.03 * g]), 0.075 * g, 0.095 * g, { ...M, bone: { chest: 0.45, scapR: 0.55 }, k: 0.09 * g, oval: { axis: [1, 0, 0], k: 0.62 }, tag: 'body', skin: 0.07 * g });
  s.cone(add(mid, [0.055 * g, 0.12 * g, -0.01 * g]), add(A.shoulder, [0.022 * g, 0.05 * g, 0.0]), 0.018 * g, 0.03 * g, { ...M, bone: 'scapR', k: 0.06 * g, tag: 'body' });          // spine of the shoulder blade
  s.ball(add(A.shoulder, [0.008 * g, 0.0, 0.0]), [0.085 * g, 0.105 * g, 0.095 * g], { ...M, bone: { scapR: 0.4, humR: 0.6 }, k: 0.07 * g, tag: 'body' });                              // point of the shoulder
  s.cone(add(A.scap, [0.125 * g, -0.3 * g, 0.12 * g]), add(A.elbow, [0.008 * g, 0.03 * g, 0.03 * g]), 0.115 * g, 0.068 * g, { ...M, bone: { scapR: 0.35, humR: 0.65 }, k: 0.08 * g, oval: { axis: [1, 0, 0], k: 0.72 }, tag: 'body', skin: 0.06 * g });   // triceps
  s.cone(add(A.shoulder, [0, -0.03 * g, 0.02 * g]), add(A.elbow, [0, 0.01, -0.02 * g]), 0.085 * g, 0.075 * g, { ...M, bone: 'humR', k: 0.06 * g, tag: 'body' });
  s.ball([0.085 * g, A.elbow[1] + 0.05 * g, A.shoulder[2] + 0.03 * g], [0.1 * g, 0.12 * g, 0.12 * g], { ...M, bone: { chest: 0.7, humR: 0.3 }, k: 0.07 * g, tag: 'body' });                 // breast muscle
  const arm = { ...M, group: 'arm', bone: (x, y, z) => { const t = step(A.elbow[1] - 0.05 * g, A.elbow[1] + 0.07 * g, y), w = fw(x, y); for (const k in w) w[k] *= 1 - t; if (t) w.humR = t; return w; }, tag: 'leg', skin: 0.03 };
  const e = A.elbow, c = A.carpus, f = A.fetlock, hf = A.hoof; s.link('arm', 0.075 * g);
  s.cone(add(e, [0.0, 0.03 * g, 0.005 * g]), lerp3(e, c, 0.52), 0.078 * g, 0.05 * L, { ...arm, k: 0.03, oval: { axis: [1, 0, 0], k: 0.84 } }); s.cone(lerp3(e, c, 0.42), add(c, [0, 0.035 * L, 0]), 0.053 * L, 0.041 * L, { ...arm, k: 0.03 });
  s.cone(add(e, [0.018 * g, -0.03 * g, -0.03 * g]), add(lerp3(e, c, 0.6), [0.006, 0, -0.018 * L]), 0.036 * g, 0.018 * L, { ...arm, k: 0.028 });                                              // extensor along the front of the forearm
  s.ball(add(c, [0, 0.004 * L, -0.007 * L]), [0.044 * L, 0.062 * L, 0.049 * L], { ...arm, k: 0.022 }); s.ball(add(c, [0, 0.018 * L, 0.03 * L]), [0.026 * L, 0.03 * L, 0.022 * L], { ...arm, k: 0.018 }); s.ball(add(c, [0, -0.042 * L, -0.012 * L]), [0.037 * L, 0.026 * L, 0.035 * L], { ...arm, k: 0.016 });      // knobbly knee
  s.cone(add(c, [0, -0.035 * L, -0.006 * L]), add(f, [0, 0.035 * L, -0.004 * L]), 0.0325 * L, 0.03 * L, { ...arm, k: 0.02 }); s.cone(add(c, [0, -0.05 * L, 0.024 * L]), add(f, [0, 0.03 * L, 0.02 * L]), 0.0165 * L, 0.0185 * L, { ...arm, k: 0.007 });   // cannon bone, then the tendons behind it
  hoofed(s, f, hf, L, arm, 'arm', 1);

  // ---------- hindquarters ----------
  const hw = limb(['tib', 'mt', 'htoe'].map((n) => n + 'R'), [B.hock[1] + 0.005, B.fetlock[1] - 0.005], [0.05 * L, 0.03 * L]), h = B.hip, st = B.stifle, hh = B.hock, hfet = B.fetlock, hho = B.hoof;
  const thigh = (x, y, z) => { const t = step(st[1] + 0.02 * g, st[1] + 0.3 * g, y); return { femR: 1 - t * 0.55, hips: t * 0.55 }; };
  s.ball(add(h, [0.012 * g, 0.07 * g, 0.0]), [0.135 * g, 0.16 * g, 0.24 * g], { ...M, bone: { hips: 0.75, femR: 0.25 }, k: 0.09 * g, tag: 'body', skin: 0.07 * g });
  s.ball(add(h, [0.062 * g, 0.15 * g, -0.2 * g]), [0.045 * g, (calf ? 0.022 : 0.035) * g, 0.06 * g], { ...M, bone: 'hips', k: 0.06 * g, tag: 'body' });                                                          // hip bone
  s.cone(add(h, [0.028 * g, -0.03 * g, 0.03 * g]), add(st, [-0.012 * g, 0.03 * g, 0.03 * g]), 0.185 * g, 0.115 * g, { ...M, bone: thigh, k: 0.08 * g, oval: { axis: [1, 0, 0], k: 0.74 }, tag: 'body', skin: 0.06 * g });
  s.cone(add(h, [0.012 * g, -0.02 * g, 0.17 * g]), add(lerp3(st, hh, 0.42), [0.006 * g, 0.02 * g, 0.075 * g]), 0.125 * g, 0.062 * g, { ...M, bone: thigh, k: 0.07 * g, oval: { axis: [1, 0, 0], k: 0.72 }, tag: 'body', skin: 0.05 * g });       // hamstrings
  s.ball(add(st, [-0.008 * g, 0.005 * g, -0.012 * g]), [0.07 * g, 0.085 * g, 0.075 * g], { ...M, bone: { femR: 0.5, tibR: 0.5 }, k: 0.05 * g, tag: 'body' });
  s.ball([0.185 * g, st[1] + 0.09 * g, st[2] - 0.11 * g], [0.05 * g, 0.11 * g, 0.12 * g], { ...M, bone: { loin: 0.4, hips: 0.3, femR: 0.3 }, k: 0.08 * g, tag: 'body', skin: 0.07 * g });        // flank fold
  const gam = { ...M, group: 'gam', bone: (x, y, z) => { const t = step(st[1] - 0.13 * g, st[1] + 0.03 * g, y), w = hw(x, y); for (const k in w) w[k] *= 1 - t; if (t) { w.femR = t * 0.45; w.tibR = (w.tibR || 0) + t * 0.55; } return w; }, tag: 'leg', skin: 0.03 }; s.link('gam', 0.075 * g);
  s.cone(add(st, [0, -0.0, 0.03 * g]), lerp3(st, hh, 0.62), 0.098 * g, 0.056 * L, { ...gam, k: 0.04, oval: { axis: [1, 0, 0], k: 0.72 } }); s.cone(lerp3(st, hh, 0.55), add(hh, [0, 0.02 * L, -0.012 * L]), 0.052 * L, 0.04 * L, { ...gam, k: 0.03 });
  s.cone(add(lerp3(st, hh, 0.35), [0.002, 0.02 * g, 0.105 * g]), add(hh, [0, 0.055 * L, 0.052 * L]), 0.034 * g, 0.0175 * L, { ...gam, k: 0.026 });                                              // Achilles tendon
  s.ball(add(hh, [0, 0.0, 0.0]), [0.038 * L, 0.066 * L, 0.05 * L], { ...gam, k: 0.022 }); s.ball(add(hh, [0, 0.048 * L, 0.05 * L]), [0.0255 * L, 0.036 * L, 0.027 * L], { ...gam, k: 0.02 });     // hock and its point
  s.cone(add(hh, [0, -0.03 * L, 0.0]), add(hfet, [0, 0.035 * L, -0.002 * L]), 0.037 * L, 0.0305 * L, { ...gam, k: 0.022 }); s.cone(add(hh, [0, -0.02 * L, 0.036 * L]), add(hfet, [0, 0.03 * L, 0.022 * L]), 0.02 * L, 0.0185 * L, { ...gam, k: 0.007 });
  hoofed(s, hfet, hho, L, gam, 'gam', 0.94);
  s.cone([0, s.bones.find((b) => b.name === 'tail').pos[1], s.bones.find((b) => b.name === 'tail').pos[2]], add(s.bones.find((b) => b.name === 'tail').pos, [0, -0.115 * g, 0.05 * g]), 0.032 * g, 0.018 * g, { bone: 'tail', k: 0.03 * g, group: 'tail', tag: 'tail', oval: { axis: [0, 0.3, 1], k: 0.7 } }); s.link('tail', 0.03 * g);

  // ---------- head ----------
  const q = (a) => a.map((x) => x * hk), E0 = C.skull.at(-1)[0] / hk, lipW = (x, y, z) => { const u = H.to(x, y, z)[0] / hk, t = step(E0 - 0.24, E0 - 0.04, u); return { head: 1 - t, lip: t }; };
  loft(s, H, C.skull, { bone: lipW, k: 0.035 * hk, tag: 'head', skin: 0.03 * hk });
  const [hx, hy] = HINGE.map((x) => x * hk), jawed = (u) => step(0.12, 0.42, u / hk) * 0.75, drop = ([u, c, ...r]) => { const a = AJAR * jawed(u), x = u - hx, y = c - hy; return [hx + x * Math.cos(a) + y * Math.sin(a), hy + y * Math.cos(a) - x * Math.sin(a), ...r]; };
  loft(s, H, C.cheek.map(drop), { bone: (x, y, z) => { const t = jawed(H.to(x, y, z)[0]); return { head: 1 - t, jaw: t }; }, k: 0.055 * hk, tag: 'head', skin: 0.03 * hk });
  loft(s, J, C.chin.map(([u, c, ...r]) => [u - hx, c - hy, ...r]), { bone: 'jaw', k: 0.02 * hk, group: 'jaw', tag: 'jaw', skin: 0.014 * hk }); s.link('jaw', 0.028 * hk);
  const tl = (C.chin.at(-1)[0] - hx) * 0.58; s.ball(J.at(tl, -0.035 * hk), [0.034 * hk, 0.017 * hk, tl * 0.5], { bone: 'jaw', group: 'jaw', tag: 'tongue', k: 0.008 * hk, skin: 0.008 * hk, rot: [-C.head.tilt - AJAR, 0, 0] });
  const eyeP = H.at(C.eye.u, C.eye.v, C.eye.w), hu = C.eye.u / hk, E = C.skull.at(-1)[0] / hk, P = (u, v, w) => H.at(u * hk, v * hk, w * hk), N = (back, v, w) => H.at((E - back) * hk, v * hk, w * hk);      // P: from the poll, N: measured back from the nose
  const face = { ...M, bone: 'head', tag: 'head', skin: 0.018 * hk };
  s.ball(P(0.12, -0.07, 0.062), q([0.042, 0.09, 0.105]), { ...face, bone: { head: 0.7, jaw: 0.3 }, k: 0.05 * hk, rot: [0.5, 0, 0] });                    // cheek muscle
  s.tube([[...P(0.02, 0.0, 0.088), 0.012 * hk], [...P(hu - 0.05, -0.006, 0.098), 0.02 * hk], [...P(hu + 0.06, -0.022, 0.088), 0.019 * hk], [...P(hu + 0.17, -0.034, 0.07), 0.01 * hk]], { ...face, k: 0.045 * hk });      // cheekbone
  s.ball(P(hu + 0.13, -0.062, 0.034), q([0.036, 0.05, 0.15]), { ...face, k: 0.06 * hk, rot: [C.head.tilt, 0, 0] });                                                        // flat of the cheek
  s.tube([[...P(hu - 0.085, 0.062, 0.082), 0.012 * hk], [...P(hu - 0.02, 0.066, 0.09), (bull ? 0.022 : 0.019) * hk], [...P(hu + 0.05, 0.052, 0.088), 0.012 * hk]], { ...face, k: 0.05 * hk });                              // brow
  s.ball(H.at(C.eye.u + 0.002, C.eye.v, C.eye.w - 0.35 * C.eye.r), C.eye.r * 1.42, { ...face, k: 0.022 * hk, tag: 'eye' }); s.ball(eyeP, C.eye.r * 1.2, { ...M, op: 'cut', k: 0.004 });
  s.cone(P(hu + 0.034, 0.008, 0.108), P(hu + 0.075, -0.018, 0.1), 0.005 * hk, 0.003 * hk, { ...M, op: 'cut', k: 0.012 * hk });                              // tear gland
  if (bull) { s.cone(H.at(0.05, 0.075, 0.055), H.at(0.044, 0.1, 0.099), 0.042, 0.035, { ...M, bone: 'head', k: 0.035, tag: 'pedicle' }); s.cone(H.at(0.045, 0.074, 0.055), H.at(0.045, 0.074, -0.055), 0.034, 0.034, { bone: 'head', k: 0.045, tag: 'head' }); }
  // muzzle: swollen sides, wide comma nostrils that droop backwards, a full upper lip hanging past the chin
  const lipO = { ...M, bone: lipW, tag: 'muzzle', skin: 0.018 * hk };
  s.ball(N(0.1, 0.012, 0.062), q([0.042, 0.06, 0.066]), { ...lipO, k: 0.04 * hk, rot: [0.6, 0, 0] }); s.ball(N(0.075, -0.088, 0.048), q([0.05, 0.04, 0.06]), { ...lipO, k: 0.045 * hk, rot: [0.6, 0, 0] });
  s.tube([[...N(0.03, 0.044, 0.06), 0.01 * hk], [...N(0.052, 0.04, 0.09), 0.014 * hk], [...N(0.09, 0.018, 0.103), 0.013 * hk], [...N(0.13, -0.012, 0.098), 0.008 * hk]], { ...lipO, k: 0.018 * hk });      // rolled rim over the nostril
  s.tube(NOSTRIL.map(([b, v, w, r]) => [...N(b, v, w), r * hk]), { ...M, op: 'cut', k: 0.007 * hk });
  s.cone(N(-0.004, -0.02, 0), N(0.012, -0.15, 0), 0.004 * hk, 0.005 * hk, { op: 'cut', k: 0.012 * hk });                                                     // groove down the lip
  if (!calf) { const B0 = C.bell.pts; s.tube(B0.map(([y, z, r]) => [0, y, z, r]), { bones: ['head', 'bell', 'bell', 'bell', 'bell'].slice(0, B0.length), k: 0.05 * g, group: 'bell', tag: 'bell', oval: { axis: [1, 0, 0], k: 0.42 } }); s.link('bell', 0.07 * g); }
  s.part((x, y) => y, [0, -0.2, 0], 3, { op: 'cut', k: 0.004 });

  // ---------- skin detail ----------
  const detail = (x, y, z, t) => {
    let d = 0; const b = (t.body || 0) + (t.neck || 0) * 0.6, X = Math.abs(x);
    if (b > 0.1) { const rib = step(zc - 0.05, zc + 0.12 * g, z) * step(zh + 0.02, zh - 0.22 * g, z) * step(0.12 * g, 0.24 * g, X), yy = y / g; d += b * rib * 0.00035 * g * Math.sin(((z + (1.45 - yy) * 0.22 * g) / (0.086 * g)) * 6.283); d += b * 0.004 * g * fbm(x * 5, y * 5, z * 5, 2); d -= 0.022 * g * Math.exp(-(((X - 0.24 * g) / (0.1 * g)) ** 2 + ((y - (st[1] + 0.42 * g)) / (0.09 * g)) ** 2 + ((z - (st[2] - 0.08 * g)) / (0.11 * g)) ** 2)); }
    if (t.neck) d += t.neck * 0.004 * g * noise(x * 7, y * 16 + z * 9, z * 5);
    const hd = (t.head || 0) + (t.muzzle || 0) * 0.5; if (hd > 0.1) { const [u, v] = H.to(x, y, z); d += hd * hk * 0.0016 * fbm(x * 30, y * 30, z * 30, 2); if (u > 0.26 * hk && u < 0.55 * hk) d += hd * hk * 0.0022 * Math.max(0, noise(u * 13 / hk, v * 42 / hk, 3 + Math.sign(x))); }
    if (t.leg) d += t.leg * 0.0012 * L * noise(x * 60, y * 9, z * 60);
    return d;
  };
  return { s, C, H, NK, detail, ...finish(kind, C, H, J, NK, s) };
}

/** Pastern, two splayed toes with a cleft between them, and dewclaws. */
function hoofed(s, f, h, L, o, group, size) {
  const k = L * size; s.ball(add(f, [0, 0, 0.002]), [0.039 * L, 0.047 * L, 0.045 * L], { ...o, k: 0.02 }); s.cone(add(f, [0, -0.02 * L, -0.012 * L]), [h[0], 0.075 * k, h[2] + 0.012 * k], 0.034 * L, 0.036 * k, { ...o, k: 0.02 });
  for (const q of [-1, 1]) {
    const g = group + (q < 0 ? 'a' : 'b'), hoof = { ...o, group: g, tag: 'hoof', skin: 0.012 }, X = (d) => h[0] + q * d * k; s.link(g, 0.006);
    s.cone([X(0.0315), 0.038 * k, h[2] + 0.045 * k], [X(0.034), 0.02 * k, h[2] - 0.062 * k], 0.041 * k, 0.0235 * k, { ...hoof, k: 0.02, oval: { axis: [1, 0, 0], k: 0.74 } }); s.cone([X(0.03), 0.058 * k, h[2] + 0.022 * k], [X(0.0325), 0.04 * k, h[2] - 0.03 * k], 0.036 * k, 0.024 * k, { ...hoof, k: 0.025, oval: { axis: [1, 0, 0], k: 0.8 } });
    s.cone(add(f, [q * 0.021 * L, -0.012 * L, 0.036 * L]), add(f, [q * 0.026 * L, -0.052 * L, 0.054 * L]), 0.0145 * L, 0.0095 * L, { ...o, group: g + 'd', tag: 'hoof', k: 0.01, skin: 0.012 }); s.link(g + 'd', 0.012);
  }
}

const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Linear albedo per animal. */
const COAT = {
  bull: { main: [0.044, 0.0305, 0.0225], dark: [0.0205, 0.0155, 0.0128], grizzle: [0.108, 0.086, 0.067], leg: [0.17, 0.142, 0.112], face: [0.05, 0.036, 0.027], bridge: [0.07, 0.051, 0.038], muzzle: [0.098, 0.076, 0.058], chin: [0.14, 0.113, 0.088], inner: [0.27, 0.225, 0.18], ear: [0.052, 0.039, 0.03] },
  cow: { main: [0.074, 0.048, 0.032], dark: [0.036, 0.0245, 0.018], grizzle: [0.122, 0.092, 0.066], leg: [0.19, 0.155, 0.12], face: [0.09, 0.061, 0.042], bridge: [0.105, 0.073, 0.051], muzzle: [0.115, 0.086, 0.064], chin: [0.17, 0.135, 0.104], inner: [0.3, 0.25, 0.2], ear: [0.088, 0.062, 0.044] },
  calf: { main: [0.176, 0.111, 0.069], dark: [0.102, 0.061, 0.039], grizzle: [0.211, 0.138, 0.089], leg: [0.215, 0.152, 0.101], face: [0.148, 0.093, 0.06], bridge: [0.167, 0.108, 0.072], muzzle: [0.086, 0.058, 0.042], chin: [0.163, 0.116, 0.082], inner: [0.32, 0.252, 0.192], ear: [0.142, 0.087, 0.055] },
};

/** Everything that is not shape: paint, hair length and direction, triangle budget, eyes and ears, and facts the runtime needs. */
function finish(kind, C, H, J, NK, s) {
  const { fore: A, hind: B, g } = C, K = COAT[kind], hk = C.head.k, bull = kind === 'bull', calf = kind === 'calf', E = C.skull.at(-1)[0] / hk, top = Math.max(...C.torso.map((t) => t[1] + t[2])), hu = C.eye.u / hk, [hx, hy] = HINGE.map((x) => x * hk), tl = s.bones.find((b) => b.name === 'tail').pos;
  const NOSE = [0.016, 0.0122, 0.011], MOUTH = [0.145, 0.07, 0.064], TONGUE = [0.175, 0.088, 0.082], HOOF = [0.03, 0.024, 0.02], MUD = [0.075, 0.053, 0.034];
  const paint = ({ x, y, z, nx, ny, nz, tags: t, ao }) => {
    const X = Math.abs(x), n1 = fbm(x * 3.1, y * 3.1, z * 3.1, 3), n2 = fbm(x * 11 + 5, y * 7, z * 11, 3), n3 = noise(x * 34, y * 20, z * 34);
    const head = clamp((t.head || 0) + (t.muzzle || 0) + (t.jaw || 0) + (t.tongue || 0) + (t.eye || 0) + (t.pedicle || 0)), leg = clamp((t.leg || 0) + (t.hoof || 0)), neck = t.neck || 0, bell = t.bell || 0;
    const yy = y / top, hump = Math.exp(-(((z - A.scap[2]) / (0.42 * g)) ** 2)) * step(0.72, 0.98, yy), spine = step(0.075 * g, 0.0, X) * step(0.75, 0.88, yy);
    // body: chocolate, lighter grizzled hump and shoulders, near black toward the brisket and belly
    let c = mix3(K.main, K.dark, clamp(step(0.72, 0.5, yy) * 0.8 + neck * step(NK.o[1] + 0.05, NK.o[1] - 0.25 * g, y) * 0.5 + n1 * 0.25)); c = mix3(c, K.grizzle, clamp(hump * 0.62 + step(0.1, 0.6, n1) * 0.18 + step(0.25, 0.75, n2) * 0.16 * step(0.55, 0.9, yy))); c = mix3(c, K.dark, spine * 0.55);
    const inner = X < A.elbow[0] && nx * Math.sign(x) < -0.2 ? 1 : 0; c = mix3(c, K.grizzle, step(0.1, 0.9, z / (B.hock[2] || 1)) * step(0.3, 0.95, nz) * step(0.75, 0.55, yy) * 0.45);
    let fur = 0.35 + 0.36 * hump + 0.08 * step(0.62, 0.5, yy) - 0.07 * step(0.0, 0.5, z / g) + 0.05 * n1, gloss = 0.02, mat = MAT.coat;
    // neck: a heavier mane above, long hair at the throat
    const nv = NK.to(x, y, z)[1]; fur = mix(fur, 0.42 + 0.34 * step(0.02 * g, 0.2 * g, nv) + 0.2 * step(-0.08 * g, -0.24 * g, nv), neck);
    if (leg > 0) {
      const fr = z < (A.scap[2] + B.hip[2]) / 2, joint = fr ? A.carpus[1] : B.hock[1], up = fr ? A.elbow[1] : B.stifle[1], pale = step(mix(joint, up, 0.62), joint - 0.12 * g, y + n2 * 0.05 * g), lc = mix3(K.leg, mix3(K.main, K.leg, 0.45), clamp(step(-0.1, -0.9, nz) * 0.62 - inner * 0.5 + n2 * 0.4));
      c = mix3(c, lc, leg * pale); const mud = step(0.2 * g + n1 * 0.12 * g, 0.02, y) * 0.6 * (calf ? 0.4 : 1); c = mix3(c, MUD, leg * mud); fur = mix(fur, mix(0.24, 0.1, pale), leg);
    }
    if (t.hoof > 0.4) { const k = step(0.4, 0.8, t.hoof); c = mix3(c, mix3(HOOF, MUD, step(0.02, 0.0, y) * 0.6 + 0.25 * step(0, 0.5, n2)), k); fur *= 1 - k; gloss = mix(gloss, 0.3, k); if (k > 0.5) mat = MAT.horn; }
    if (t.tail > 0.3) { fur = mix(fur, 0.6, t.tail); c = mix3(c, K.main, t.tail * 0.6); }
    if (kind === 'cow') { const vulva = Math.exp(-(((x) / 0.055) ** 2 + ((y - (tl[1] - 0.17)) / 0.11) ** 2)) * step(0.1, 0.7, nz) * step(0.2, 0.7, z); c = mix3(c, [0.34, 0.27, 0.21], vulva * 0.85); fur = mix(fur, 0.16, vulva); }
    if (bell && C.bell) { const lo = C.bell.pts.at(-1)[0], hi = C.bell.top[1]; c = mix3(c, mix3(K.dark, K.main, 0.35), bell); fur = mix(fur, 0.95 - 0.55 * step(lo + 0.3 * (hi - lo), lo - 0.01, y), bell * step(hi + 0.02, hi - 0.1 * g, y)); }
    if (head > 0) {
      const [U, V] = H.to(x, y, z), u = U / hk, v = V / hk, w = X / hk, back = E - u; let h = mix3(K.face, K.bridge, step(0.02, 0.075, v) * step(0.2, 0.42, u) * 0.8); h = mix3(h, K.dark, step(0.05, -0.06, v) * step(0.32, 0.1, u) * 0.45); h = mix3(h, K.muzzle, step(0.24, 0.08, back + n2 * 0.03)); h = mix3(h, K.chin, clamp(t.jaw || 0) * step(0.34, 0.5, u) * 0.9);
      let hf = mix(0.2, 0.11, step(0.0, 0.3, u)); hf = mix(hf, 0.2, step(-0.06, -0.14, v) * step(0.4, 0.1, u)); hf = mix(hf, 0.045, step(0.22, 0.09, back)); hf = mix(hf, 0.16, clamp(t.jaw || 0) * 0.8); if (bull) hf = mix(hf, 0.34, step(0.07, 0.0, Math.hypot(u - 0.05, v - 0.1)) * 0.8);
      const ring = step(0.052, 0.026, Math.hypot(u - hu, (v - C.eye.v / hk) * 1.15)) * step(0.05, 0.09, w); h = mix3(h, mix3(K.dark, [0.02, 0.014, 0.011], 0.5), ring * 0.75); hf = mix(hf, 0.05, ring);
      // bare skin: the small patch between the nostrils, their rims and the inside, the lip edge
      const airway = outsideNostril([back, v, w]), patchN = step(0.03, 0.01, w + 0.3 * Math.max(0, -v - 0.01) + n2 * 0.004) * step(0.065, 0.035, back) * step(-0.09, -0.045, v) * step(0.03, -0.005, v + n2 * 0.01), hole = step(0.006, 0.001, airway), rim = step(0.017, 0.004, airway) * 0.8, lip = step(-0.105, -0.128, v) * step(0.3, 0.2, back) * step(-0.1, -0.7, ny) * (1 - (t.jaw || 0));
      const bare = clamp(Math.max(patchN * 0.8, hole, rim)); h = mix3(h, mix3(NOSE, [0.006, 0.005, 0.005], hole), bare); h = mix3(h, [0.028, 0.021, 0.018], lip * 0.8); hf *= 1 - Math.max(bare, lip * 0.9); gloss = mix(gloss, 0.42, Math.max(bare, lip, step(0.09, 0.05, back) * 0.2)); if (bare > 0.8 || lip > 0.7) mat = MAT.skin;
      // the mouth from inside: tongue and floor below, a pale toothless pad above, dark lips around them
      const low = clamp((t.jaw || 0) + (t.tongue || 0)), nu = dot([nx, ny, nz], H.b), nj = dot([nx, ny, nz], J.b), roof = (1 - low) * step(-0.064, -0.076, v) * step(0.3, 0.26, back) * step(0.066, 0.082, back), deep = Math.max(low * step(0.25, 0.55, nj) * step(0.08, 0.095, back), roof * step(-0.25, -0.55, nu)) * step(0.044, 0.034, w) * step(0.27, 0.2, back), edge = Math.max(low * step(-0.05, 0.3, nj), roof * step(0, -0.3, nu)) * (1 - deep);
      h = mix3(h, [0.028, 0.021, 0.018], edge * 0.85); h = mix3(h, mix3(MOUTH, TONGUE, clamp(t.tongue || 0)), deep); hf *= 1 - Math.max(deep, edge * 0.9); if (deep > 0.5) { mat = MAT.mouth; gloss = 0.5; }
      c = mix3(c, h, head); fur = mix(fur, hf, head);
    }
    const k = 1 + 0.2 * n3 + 0.16 * n2; return { rgb: c.map((q) => q * k), extra: [ao, clamp(fur), gloss, mat] };
  };
  const flow = (x, y, z, n, t) => {
    const f = [0, 0, 0], put = (d, w) => { if (w) for (let k = 0; k < 3; k++) f[k] += d[k] * w; }, yy = y / top; put([x * 0.5, -0.25 - 0.75 * step(0.8, 0.55, yy), 1], (t.body || 0)); put(norm(add(NK.a.map((q) => -q), [x * 1.5, -0.55 - 0.5 * step(NK.o[1], NK.o[1] - 0.25 * g, y), 0])), t.neck || 0);
    put([0, -1, 0.12], (t.leg || 0) + (t.hoof || 0)); put([0, -1, 0.25], (t.tail || 0)); put([0, -1, 0.02], (t.bell || 0) * 1.5); const hd = (t.head || 0) + (t.eye || 0) + (t.pedicle || 0); put(add(H.a.map((q) => -q), [Math.sign(x) * 0.15, -0.35, 0]), hd); put(add(H.a.map((q) => -q * 0.5), [0, -0.9, 0]), (t.muzzle || 0)); put(add(H.a.map((q) => -q * 0.6), [0, -0.7, 0]), (t.jaw || 0) + (t.tongue || 0));
    if (n[2] < -0.6 && !hd) put([0, -1, 0], (-n[2] - 0.6) * 2); return f;
  };
  const isHead = (t) => (t.head || 0) + (t.muzzle || 0) + (t.jaw || 0) + (t.tongue || 0) + (t.eye || 0) + (t.pedicle || 0) > 0.5, isNose = (i, m) => (m.tags[i].muzzle || 0) > 0.25 || (isHead(m.tags[i]) && E - H.to(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])[0] / hk < 0.13), isLeg = (t) => (t.leg || 0) + (t.hoof || 0) > 0.5;
  const budget = { bull: [[2600, 5000, 5300, 3900], [340, 1160, 1700, 1300], [90, 330, 720, 560]], cow: [[2200, 4500, 5100, 3900], [320, 1080, 1650, 1250], [90, 310, 700, 540]], calf: [[1400, 3200, 4500, 2800], [260, 890, 1500, 950], [80, 280, 680, 460]] }[kind];
  const lods = budget.map(([n, h, l, b]) => (m) => [{ test: (i) => isNose(i, m), tris: n }, { test: (i) => isHead(m.tags[i]), tris: h }, { test: (i) => isLeg(m.tags[i]), tris: l }, { test: () => true, tris: b }]);
  /** detail 2 near, 1 mid, 0 far */
  const extras = (detail) => {
    const out = [], P = (u, v, w) => H.at(u * hk, v * hk, w * hk); for (const [side, q] of [['L', -1], ['R', 1]]) {
      const c = H.at(C.eye.u, C.eye.v, C.eye.w * q); if (detail) out.push(...eye({ c, out: add([q * 0.9, 0, 0], H.dir(0.34, 0.22), 1), nose: H.a, r: C.eye.r, side, detail, fur: K.face, lash: kind === 'cow' ? 0.026 : calf ? 0.017 : 0.014, open: bull ? [0.4, 0.32] : [0.5, 0.36] }));
      const e = bull ? { dir: [0.8 * q, 0.42, 0.34], len: 0.25 } : { dir: [0.74 * q, 0.62, 0.2], len: calf ? 0.17 : 0.245 }, wk = e.len / 0.25; out.push(...ear({ base: P(-0.004, bull ? 0.044 : 0.058, 0.088 * q), dir: e.dir, open: [0.42 * q, -0.22, -0.9], len: e.len, wide: [[0, 0.036 * wk], [0.18, 0.056 * wk], [0.45, 0.066 * wk], [0.72, 0.05 * wk], [0.92, 0.02 * wk], [1, 0.002]], roll: [[0, 2.3], [0.2, 1.75], [0.5, 1.2], [1, 0.8]], back: K.ear, inner: K.inner, rim: K.dark, bone: 'ear' + side, detail }));
      if (detail === 2) for (let i = 0; i < 4; i++) { const a = 0.17 + i * 0.36, front = C.chin.at(-3)[0] - hx + 0.022 * hk; out.push(...spike({ base: J.at(front - (1 - Math.cos(a)) * 0.05 * hk, C.chin.at(-3)[1] - hy + 0.012 * hk, q * Math.sin(a) * 0.043 * hk), dir: J.dir(0.4 * Math.cos(a), 1, 0.2 * q * Math.sin(a)), len: 0.024 * hk, r: 0.0046 * hk, curl: J.a.map((x) => -x), bend: 0.1, flat: 1.5, taper: 0.22, rgb: [0.3, 0.22, 0.13], tip: [0.5, 0.42, 0.29], extra: [0.8, 0, 0.6, MAT.horn], w: { jaw: 1 }, seg: 6, rings: 3 })); }        // eight front teeth, all of them below
    } return out;
  };
  const cut = (v) => v.map((q) => +q.toFixed(4)), meta = { top: +top.toFixed(3), feet: [[A.hoof[0], A.hoof[2]], [B.hoof[0], B.hoof[2]]], foreLeg: A.elbow[1], mouth: cut(H.at((E - 0.05) * hk, -0.115 * hk)), chin: cut(H.at((E - 0.13) * hk, -0.16 * hk)), eye: cut(H.at(C.eye.u, C.eye.v, C.eye.w)), eyeR: C.eye.r, forehead: cut(H.at(0.12 * hk, 0.1 * hk)), tilt: C.head.tilt, antler: bull ? cut(H.at(0.044, 0.1, 0.108)) : null, belly: +Math.min(...C.torso.slice(4, 9).map((t) => t[1] - t[3])).toFixed(3), length: +(C.torso.at(-1)[0] - H.at(E * hk)[2]).toFixed(3) };
  return { paint, flow, limb: isLeg, lods, extras, meta };
}
