// Brown bear with its autumn fat on. Metres, facing -Z, right side is +X. The shape includes most of the coat; the shells add the rest.
import { Sculpt } from '../../../../tools/sdf.mjs';
import { clamp, mix, step, add, dot, lerp3, norm, frame, loft, limb, along, noise, fbm } from './kit.mjs';
import { eye, ear, spike, MAT } from './bits.mjs';

const A = { scap: [0.1, 1.12, -0.34], shoulder: [0.185, 0.8, -0.53], elbow: [0.2, 0.55, -0.34], wrist: [0.185, 0.118, -0.4], paw: [0.18, 0, -0.475] };
const B = { hip: [0.165, 0.85, 0.5], knee: [0.222, 0.52, 0.345], ankle: [0.186, 0.13, 0.61], paw: [0.19, 0, 0.5] };
// [z, centre y, up, down, half width]: hump over the shoulders, a dip, a round rump, a belly that hangs
const TORSO = [[-0.74, 0.81, 0.03, 0.04, 0.04], [-0.7, 0.81, 0.13, 0.16, 0.14], [-0.6, 0.82, 0.27, 0.285, 0.235], [-0.47, 0.84, 0.355, 0.33, 0.285, 1.85], [-0.34, 0.85, 0.375, 0.355, 0.302, 1.75], [-0.21, 0.85, 0.34, 0.375, 0.32, 1.85], [-0.05, 0.84, 0.285, 0.395, 0.345], [0.13, 0.83, 0.266, 0.395, 0.358], [0.31, 0.83, 0.268, 0.355, 0.35], [0.47, 0.82, 0.258, 0.285, 0.325], [0.61, 0.805, 0.212, 0.225, 0.268], [0.715, 0.785, 0.135, 0.16, 0.185], [0.77, 0.77, 0.04, 0.05, 0.05]];
const NECK = [[-0.27, 0, 0.04, 0.05, 0.05], [-0.15, 0, 0.22, 0.23, 0.2], [0, 0, 0.262, 0.285, 0.24, 1.9], [0.12, 0, 0.23, 0.258, 0.222, 1.9], [0.25, 0, 0.19, 0.222, 0.198], [0.36, 0, 0.162, 0.19, 0.176], [0.45, 0, 0.09, 0.1, 0.09]];
// broad skull, steep forehead, dished nose
const SKULL = [[-0.1, -0.01, 0.03, 0.04, 0.05], [-0.06, -0.005, 0.085, 0.1, 0.108], [0, 0, 0.108, 0.122, 0.14], [0.06, 0, 0.112, 0.124, 0.146], [0.115, -0.002, 0.102, 0.116, 0.134], [0.16, -0.012, 0.081, 0.102, 0.109], [0.2, -0.025, 0.059, 0.087, 0.083], [0.25, -0.034, 0.051, 0.073, 0.0665, 2.3], [0.3, -0.036, 0.051, 0.064, 0.0605, 2.5], [0.342, -0.036, 0.051, 0.06, 0.057, 2.6], [0.367, -0.038, 0.043, 0.054, 0.05, 2.5], [0.382, -0.04, 0.023, 0.04, 0.033], [0.389, -0.042, 0.006, 0.012, 0.012]];
const JAW = [[0.07, -0.084, 0.012, 0.022, 0.05], [0.12, -0.094, 0.018, 0.036, 0.076], [0.18, -0.0985, 0.017, 0.035, 0.066], [0.24, -0.0985, 0.015, 0.031, 0.055], [0.3, -0.097, 0.013, 0.026, 0.045], [0.337, -0.094, 0.01, 0.019, 0.034], [0.358, -0.092, 0.003, 0.006, 0.01]];
const EYE = [0.19, 0.0185, 0.0665], HINGE = [0.055, -0.055], AJAR = 0.4;       // the mouth is sculpted open, so that it has an inside; the rig shuts it

export function sculptBear() {
  const s = new Sculpt(), H = frame([0, 0.985, -0.93], [0, -Math.sin(0.32), -Math.cos(0.32)]), J = frame(H.at(...HINGE), H.dir(Math.cos(AJAR), -Math.sin(AJAR))), NK = frame([0, 0.905, -0.53], [0, 0.17, -0.985]), T = frame([0, 0, 0], [0, 0, 1]), M = { mirror: true }, P = H.at;
  s.bone('hips', null, [0, 0.88, 0.45]); s.bone('loin', 'hips', [0, 0.92, 0.14]); s.bone('chest', 'loin', [0, 0.94, -0.14]); s.bone('neck1', 'chest', NK.at(0.02, 0.03)); s.bone('neck2', 'neck1', NK.at(0.2, 0.01)); s.bone('head', 'neck2', H.at(-0.02, -0.01)); s.bone('jaw', 'head', J.o); s.bone('lip', 'head', H.at(0.23, -0.02));
  const tail = [0, 0.87, 0.74]; s.bone('tail', 'hips', tail); s.bonePair('ear', 'head', P(0.012, 0.074, 0.1)); s.bonePair('eye', 'head', P(...EYE)); s.bonePair('lid', 'head', P(...EYE));
  s.bonePair('scap', 'chest', A.scap); s.bonePair('hum', 'scap', A.shoulder); s.bonePair('rad', 'hum', A.elbow); s.bonePair('paw', 'rad', A.wrist); s.bonePair('fem', 'hips', B.hip); s.bonePair('tib', 'fem', B.knee); s.bonePair('foot', 'tib', B.ankle);

  loft(s, T, TORSO, { bone: along((x, y, z) => -z, ['chest', 'loin', 'hips'], [0.02, -0.29], [0.17, 0.15]), k: 0.09, tag: 'body', skin: 0.06 });
  loft(s, NK, NECK, { bone: along((x, y, z) => -NK.to(x, y, z)[0], ['chest', 'neck1', 'neck2', 'head'], [-0.01, -0.19, -0.38], [0.08, 0.08, 0.035]), k: 0.1, tag: 'neck', skin: 0.05 });
  s.ball([0, 1.07, -0.31], [0.18, 0.165, 0.32], { bone: { chest: 1 }, k: 0.12, tag: 'body', skin: 0.05, rot: [0.1, 0, 0] });                                                              // hump
  s.ball([0, 0.53, 0.06], [0.28, 0.13, 0.4], { bone: { loin: 0.8, chest: 0.2 }, k: 0.12, tag: 'body', skin: 0.06 });                                                                      // belly fat

  // ---------- forelimb: a pillar, bowed in at the wrist ----------
  const { shoulder: sh, elbow: e, wrist: c } = A, fw = limb(['radR', 'pawR'], [c[1]], [0.04]), arm = { ...M, group: 'arm', tag: 'leg', skin: 0.03, bone: (x, y) => { const t = step(e[1] - 0.06, e[1] + 0.05, y), w = fw(x, y); for (const k in w) w[k] *= 1 - t; if (t) w.humR = t; return w; } }; s.link('arm', 0.09);
  s.cone(add(A.scap, [0.05, -0.06, 0]), add(sh, [0.01, 0.02, 0.03]), 0.11, 0.135, { ...M, bone: { chest: 0.45, scapR: 0.55 }, k: 0.11, oval: { axis: [1, 0, 0], k: 0.66 }, tag: 'body', skin: 0.06 }); s.ball(add(sh, [0.008, -0.02, 0.01]), [0.115, 0.14, 0.13], { ...M, bone: { scapR: 0.4, humR: 0.6 }, k: 0.1, tag: 'body', skin: 0.05 });
  s.cone(add(A.scap, [0.115, -0.24, 0.1]), add(e, [0.004, 0.02, 0.035]), 0.13, 0.095, { ...M, bone: { scapR: 0.35, humR: 0.65 }, k: 0.1, oval: { axis: [1, 0, 0], k: 0.74 }, tag: 'body', skin: 0.05 });
  s.tube([[...add(e, [0, 0.05, 0.02]), 0.132], [...add(lerp3(e, c, 0.28), [0.004, 0, 0.004]), 0.121], [...lerp3(e, c, 0.62), 0.101], [...add(c, [0, 0.02, 0]), 0.088], [...add(c, [0, -0.045, -0.02]), 0.082]], { ...arm, steps: 10, k: 0.04, oval: { axis: [1, 0, 0], k: 0.92 } }); s.ball(add(e, [0.002, 0.01, 0.075]), [0.045, 0.06, 0.045], { ...arm, k: 0.05 });
  paw(s, A.paw, arm, 'arm', 1);
  // ---------- hind limb: big ham, short shank, flat foot ----------
  const { hip: h, knee: kn, ankle: an } = B, hw = limb(['tibR', 'footR'], [an[1] + 0.01], [0.045]), thigh = (x, y) => { const t = step(kn[1] + 0.02, kn[1] + 0.27, y); return { femR: 1 - t * 0.55, hips: t * 0.55 }; };
  const gam = { ...M, group: 'gam', tag: 'leg', skin: 0.03, bone: (x, y) => { const t = step(kn[1] - 0.12, kn[1] + 0.03, y), w = hw(x, y); for (const k in w) w[k] *= 1 - t; if (t) { w.femR = t * 0.45; w.tibR = (w.tibR || 0) + t * 0.55; } return w; } }; s.link('gam', 0.09);
  s.ball(add(h, [-0.005, 0.02, 0.0]), [0.155, 0.19, 0.225], { ...M, bone: { hips: 0.75, femR: 0.25 }, k: 0.11, tag: 'body', skin: 0.06 }); s.cone(add(h, [0.02, -0.05, 0.01]), add(kn, [-0.012, 0.02, 0.03]), 0.2, 0.14, { ...M, bone: thigh, k: 0.1, oval: { axis: [1, 0, 0], k: 0.74 }, tag: 'body', skin: 0.05 });
  s.cone(add(h, [0.01, -0.06, 0.12]), add(lerp3(kn, an, 0.4), [0.004, 0.02, 0.05]), 0.14, 0.088, { ...M, bone: thigh, k: 0.09, oval: { axis: [1, 0, 0], k: 0.76 }, tag: 'body', skin: 0.05 }); s.ball([0.2, kn[1] + 0.08, kn[2] - 0.06], [0.075, 0.12, 0.12], { ...M, bone: { loin: 0.4, hips: 0.3, femR: 0.3 }, k: 0.1, tag: 'body', skin: 0.06 });
  s.tube([[...add(kn, [0, 0.0, 0.03]), 0.142], [...add(lerp3(kn, an, 0.4), [0, 0, 0.012]), 0.123], [...add(lerp3(kn, an, 0.8), [0, 0, 0.006]), 0.095], [...add(an, [0, -0.04, 0]), 0.078]], { ...gam, steps: 10, k: 0.04, oval: { axis: [1, 0, 0], k: 0.86 } });
  s.ball(add(an, [0, -0.072, 0.03]), [0.062, 0.062, 0.075], { ...gam, k: 0.04, tag: 'paw' }); s.cone([an[0], 0.062, an[2] - 0.02], [B.paw[0], 0.05, B.paw[2] - 0.03], 0.064, 0.066, { ...gam, k: 0.03, tag: 'paw' }); paw(s, B.paw, gam, 'gam', 0.97);
  s.cone(tail, add(tail, [0, -0.08, 0.055]), 0.05, 0.03, { bone: 'tail', k: 0.05, tag: 'tail', group: 'tail' }); s.link('tail', 0.05);

  // ---------- head ----------
  const face = { ...M, bone: 'head', tag: 'head', skin: 0.016 }, lipW = (x, y, z) => { const t = step(0.17, 0.3, H.to(x, y, z)[0]) * 0.8; return { head: 1 - t, lip: t }; };
  loft(s, H, SKULL, { bone: lipW, k: 0.03, tag: 'head', skin: 0.022 }); loft(s, J, JAW.map(([u, c, ...r]) => [u - HINGE[0], c - HINGE[1], ...r]), { bone: 'jaw', k: 0.016, group: 'jaw', tag: 'jaw', skin: 0.016 }); s.ball(J.at(0.155, -0.027), [0.034, 0.014, 0.115], { bone: 'jaw', group: 'jaw', tag: 'tongue', k: 0.008, skin: 0.008, rot: [-0.32 - AJAR, 0, 0] }); s.link('jaw', 0.014);
  s.ball(P(0.045, -0.045, 0.1), [0.06, 0.082, 0.095], { ...face, k: 0.05 }); s.ball(P(-0.03, -0.03, 0.09), [0.09, 0.12, 0.09], { ...face, bone: { head: 0.7, neck2: 0.3 }, k: 0.08 });                                       // jaw muscle, cheek ruff
  s.tube([[...P(0.03, -0.006, 0.134), 0.012], [...P(0.11, -0.012, 0.122), 0.018], [...P(0.175, -0.022, 0.085), 0.013], [...P(0.22, -0.034, 0.06), 0.008]], { ...face, k: 0.04 });                                          // cheekbone
  s.tube([[...P(0.1, 0.07, 0.085), 0.012], [...P(0.17, 0.045, 0.063), 0.0135], [...P(0.225, 0.012, 0.04), 0.008]], { ...face, k: 0.035 }); s.ball(add(P(...EYE), [-0.003, 0, 0.004]), 0.0175, { ...face, k: 0.014 }); s.ball(P(...EYE), 0.0155, { ...M, op: 'cut', k: 0.003 });
  s.tube([[...P(0.22, -0.068, 0.056), 0.013], [...P(0.28, -0.078, 0.049), 0.0165], [...P(0.335, -0.081, 0.037), 0.0165]], { ...face, bone: lipW, k: 0.022 });                                                                 // loose upper lip
  s.ball(P(0.372, -0.013, 0), [0.03, 0.0245, 0.03], { bone: 'lip', k: 0.012, tag: 'nose' }); s.tube([[...P(0.4, -0.014, 0.012), 0.0085], [...P(0.392, -0.012, 0.022), 0.0085], [...P(0.375, -0.02, 0.033), 0.0045]], { ...M, op: 'cut', k: 0.003 }); s.cone(P(0.4, -0.032, 0), P(0.39, -0.075, 0), 0.0028, 0.0028, { op: 'cut', k: 0.005 });
  s.part((x, y) => y, [0, -0.15, 0], 2.5, { op: 'cut', k: 0.004 });

  const detail = (x, y, z, t) => { let d = 0; const b = (t.body || 0) + (t.neck || 0); if (b) d += b * (0.011 * fbm(x * 4.5, y * 5.5, z * 4.5, 2) + 0.004 * noise(x * 16, y * 11, z * 16)); if (t.leg) d += t.leg * 0.004 * noise(x * 18, y * 11, z * 18); if (t.head) d += t.head * 0.0014 * fbm(x * 34, y * 34, z * 34, 2); return d; };
  return { s, H, detail, ...finish(H, J, NK) };
}

const TOES = [-2, -1, 0, 1, 2], ahead = (i) => 0.082 + 0.018 * (1 - (i * i) / 4);
/** Broad pad and five toes in a shallow arc. */
function paw(s, p, o, group, k) {
  s.ball([p[0], 0.045 * k, p[2] + 0.012], [0.083 * k, 0.045 * k, 0.092 * k], { ...o, k: 0.035, tag: 'paw' });
  for (const i of TOES) { const g = group + 't' + i, z = p[2] - ahead(i) * k; s.link(g, 0.012); s.cone([p[0] + i * 0.028 * k, 0.05 * k, p[2] - 0.03], [p[0] + i * 0.0325 * k, 0.027 * k, z], 0.029 * k, 0.026 * k, { ...o, k: 0.02, group: g, tag: 'paw', skin: 0.01 }); }
}
const claws = (p, k, len, bone, side, out) => { for (const i of TOES) out.push(...spike({ base: [(p[0] + i * 0.0335 * k) * side, 0.031 * k, p[2] - (ahead(i) + 0.012) * k], dir: [i * 0.05 * side, 0.12, -1], len, r: 0.0075 * k, bend: 0.42, flat: 0.7, rgb: [0.07, 0.05, 0.035], tip: [0.27, 0.2, 0.13], extra: [0.9, 0, 0.45, MAT.horn], w: { [bone]: 1 }, seg: 6, rings: 5 })); };

const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const C = { main: [0.09, 0.0565, 0.0355], dark: [0.038, 0.0245, 0.0175], gold: [0.205, 0.147, 0.093], leg: [0.038, 0.0245, 0.0175], face: [0.108, 0.071, 0.046], muzzle: [0.185, 0.132, 0.086], mud: [0.075, 0.053, 0.034], black: [0.018, 0.0135, 0.0115], nose: [0.0125, 0.0105, 0.0105], mouth: [0.19, 0.06, 0.055] };
function finish(H, J, NK) {
  const paint = ({ x, y, z, nx, ny, nz, tags: t, ao }) => {
    const X = Math.abs(x), n1 = fbm(x * 3.7, y * 3.7, z * 3.7, 3), n2 = fbm(x * 13 + 5, y * 8, z * 13, 3), n3 = noise(x * 40, y * 26, z * 40), leg = clamp((t.leg || 0) + (t.paw || 0)), neck = t.neck || 0, head = clamp((t.head || 0) + (t.nose || 0) + (t.jaw || 0) + (t.tongue || 0));
    const hump = Math.exp(-(((z + 0.36) / 0.3) ** 2)) * step(0.85, 1.14, y), low = step(0.72, 0.5, y + n1 * 0.06); let c = mix3(C.main, C.dark, clamp(low * 0.75 + n1 * 0.3)); c = mix3(c, C.gold, clamp(hump * 0.6 + step(0.05, 0.6, n1) * 0.28 + step(0.2, 0.8, n2) * 0.18) * (1 - low * 0.7)); c = mix3(c, C.dark, step(0.09, 0, X) * step(0.98, 1.08, y) * 0.35);
    let fur = 0.56 + 0.36 * hump + 0.1 * low + 0.07 * n1, gloss = 0.02, mat = MAT.coat; const nv = NK.to(x, y, z)[1]; c = mix3(c, mix3(C.main, C.gold, 0.35 + 0.4 * n1), neck * 0.6); fur = mix(fur, 0.78 + 0.14 * step(0.05, 0.2, nv), neck);
    if (leg) { const fr = z < 0.05, d = step(fr ? 0.72 : 0.62, fr ? 0.42 : 0.36, y + n1 * 0.08); c = mix3(c, mix3(C.leg, C.dark, clamp(0.4 + n2 * 0.7)), leg * d); fur = mix(fur, mix(0.62, 0.4, step(0.35, 0.12, y)), leg); c = mix3(c, C.mud, leg * step(0.13, 0.0, y + n1 * 0.05) * 0.5); fur = mix(fur, 0.17, (t.paw || 0) * step(0.1, 0.03, y)); }
    else c = mix3(c, C.leg, step(0.62, 0.45, y + n1 * 0.06) * step(0.09, 0.17, X) * 0.5);
    if (head) {
      const [u, v] = H.to(x, y, z), w = X; let h = mix3(C.face, C.gold, step(0.1, 0.0, u) * 0.35 + 0.15 * n2); h = mix3(h, C.muzzle, step(0.19, 0.27, u + n2 * 0.015) * 0.85); h = mix3(h, C.dark, step(0.03, -0.06, v) * step(0.16, 0.06, u) * 0.35); h = mix3(h, C.dark, clamp(t.jaw || 0) * 0.35);
      let hf = mix(0.5, 0.085, step(0.04, 0.24, u)); hf = mix(hf, 0.68, step(0.06, -0.02, u) * step(0.05, 0.1, w)); const er = Math.hypot(u - EYE[0], (v - EYE[1]) * 1.2), ring = step(0.034, 0.02, er) * step(0.03, 0.05, w); h = mix3(h, C.black, ring * 0.7); hf = mix(hf, 0.03, ring);
      const low = clamp((t.jaw || 0) + (t.tongue || 0)), nu = dot([nx, ny, nz], H.b), nj = dot([nx, ny, nz], J.b), gum = step(0.046, 0.035, w), roof = (1 - low) * step(-0.062, -0.074, v) * step(0.12, 0.16, u), nose = step(0.348, 0.36, u) * step(-0.05, -0.038, v);
      const inside = Math.max(low * step(0.25, 0.55, nj), roof * step(-0.25, -0.55, nu)) * gum * step(0.33, 0.312, u), lip = Math.max(low * step(-0.05, 0.3, nj), roof * step(0, -0.3, nu)) * (1 - inside);
      h = mix3(h, C.black, lip * 0.85); h = mix3(h, C.mouth, inside); h = mix3(h, C.nose, nose); hf *= 1 - Math.max(inside, nose, lip * 0.85); if (inside > 0.5) { mat = MAT.mouth; gloss = 0.6; } else if (nose > 0.5) { mat = MAT.skin; gloss = 0.72; } c = mix3(c, h, head); fur = mix(fur, hf, head);
    }
    const k = 1 + 0.2 * n3 + 0.2 * n2; return { rgb: c.map((q) => q * k), extra: [ao, clamp(fur), gloss, mat] };
  };
  const flow = (x, y, z, n, t) => {
    const f = [0, 0, 0], put = (d, w) => { if (w) for (let k = 0; k < 3; k++) f[k] += d[k] * w; }; put([x * 0.8, -0.3 - 0.7 * step(1.0, 0.7, y), 1], t.body || 0); put(norm(add(NK.a.map((q) => -q), [x * 2, -0.5 - 0.5 * step(0.95, 0.75, y), 0])), t.neck || 0); put([0, -1, 0.12], (t.leg || 0)); put([0, -0.6, -0.5], (t.paw || 0)); put([0, -1, 0.3], t.tail || 0);
    put(add(H.a.map((q) => -q), [Math.sign(x) * 0.35, -0.2, 0]), (t.head || 0) + (t.nose || 0)); put(add(J.a.map((q) => -q), [Math.sign(x) * 0.2, -0.4, 0]), (t.jaw || 0) + (t.tongue || 0)); if (n[2] > 0.6 && t.body) put([0, -1, 0], (n[2] - 0.6) * 2.5); return f;
  };
  const isHead = (t) => (t.head || 0) + (t.jaw || 0) + (t.nose || 0) + (t.tongue || 0) > 0.5, isLeg = (t) => (t.leg || 0) + (t.paw || 0) > 0.5, lods = [[5800, 5400, 4600], [1500, 1700, 1600], [360, 640, 640]].map(([h, l, b]) => (m) => [{ test: (i) => isHead(m.tags[i]), tris: h }, { test: (i) => isLeg(m.tags[i]), tris: l }, { test: () => true, tris: b }]);
  const extras = (d) => {
    const out = [], P = H.at; for (const [side, q] of [['L', -1], ['R', 1]]) {
      if (d) out.push(...eye({ c: P(EYE[0], EYE[1], EYE[2] * q), out: [0.7 * q, 0.16, -0.7], nose: add(H.a, [0, -0.2, 0]), r: 0.0132, side, detail: d, fur: C.dark, rim: [0.012, 0.01, 0.01], open: [0.46, 0.4], corner: 0.95 }));
      out.push(...ear({ base: P(0.004, 0.05, 0.098 * q), dir: [0.5 * q, 1, 0.12], open: [0.3 * q, 0, -0.95], len: 0.122, wide: [[0, 0.056], [0.3, 0.068], [0.6, 0.063], [0.82, 0.044], [0.94, 0.023], [1, 0.003]], roll: [[0, 2.2], [0.35, 1.5], [0.6, 1.05], [1, 0.75]], back: mix3(C.dark, C.main, 0.4), inner: [0.13, 0.09, 0.06], rim: C.dark, bone: 'ear' + side, detail: d, fur: [0.34, 0.42], thick: 0.009, root: 0.03 }));
      if (d) { claws(A.paw, 1, 0.082, 'paw' + side, q, out); claws(B.paw, 0.97, 0.046, 'foot' + side, q, out); }
      if (d === 2) { const tooth = (u, v, w, len, r, up, bone) => out.push(...spike({ base: up > 0 ? J.at(u - HINGE[0], v - HINGE[1], w * q) : P(u, v, w * q), dir: (up > 0 ? J : H).dir(0, up, 0.12 * q), len, r, curl: H.a.map((x) => -x), bend: 0.22, flat: 0.85, rgb: [0.46, 0.37, 0.25], tip: [0.6, 0.52, 0.38], extra: [0.8, 0, 0.6, MAT.horn], w: { [bone]: 1 }, seg: 6, rings: 3 })); tooth(0.34, -0.07, 0.029, 0.041, 0.0088, -1, 'head'); tooth(0.328, -0.088, 0.027, 0.031, 0.0078, 1, 'jaw'); for (let i = 0; i < 4; i++) { const u = 0.3 - i * 0.026; tooth(u, -0.079, 0.036 + i * 0.003, 0.0155, 0.009, -1, 'head'); tooth(u - 0.012, -0.086, 0.032 + i * 0.003, 0.011, 0.008, 1, 'jaw'); } for (const w of [0.006, 0.017]) { tooth(0.36, -0.076, w, 0.014, 0.0058, -1, 'head'); tooth(0.345, -0.086, w, 0.01, 0.005, 1, 'jaw'); } }
    } return out;
  };
  const cut = (v) => v.map((q) => +q.toFixed(4)), meta = { top: 1.24, feet: [[A.paw[0], A.paw[2]], [B.paw[0], B.paw[2]]], mouth: cut(H.at(0.345, -0.085)), chin: cut(H.at(0.26, -0.13)), eye: cut(H.at(...EYE)), eyeR: 0.0132, forehead: cut(H.at(0.1, 0.115)), tilt: 0.32, antler: null, belly: 0.41, length: 2.05 };
  return { paint, flow, limb: isLeg, lods, extras, meta };
}
