// Grey wolf in autumn coat. Metres, facing -Z, right side is +X. The shape is the animal in its fur (a shorn wolf looks like a greyhound);
// the shells only break up the outline by two to six centimetres.
import { Sculpt } from '../../../../tools/sdf.mjs';
import { clamp, mix, step, add, dot, lerp3, norm, frame, loft, limb, along, noise, fbm } from './kit.mjs';
import { eye, ear, spike, MAT } from './bits.mjs';

const A = { scap: [0.045, 0.755, -0.22], shoulder: [0.077, 0.565, -0.352], elbow: [0.088, 0.43, -0.222], carpus: [0.08, 0.175, -0.236], fetlock: [0.08, 0.056, -0.262], paw: [0.081, 0, -0.3] };
const B = { hip: [0.06, 0.655, 0.285], stifle: [0.09, 0.445, 0.175], hock: [0.076, 0.215, 0.388], fetlock: [0.074, 0.052, 0.327], paw: [0.075, 0, 0.288] };
// [z, centre y, up, down, half width]: deep narrow chest, tucked belly, level back
const EYE = [0.111, 0.0155, 0.0405], HINGE = [0.045, -0.035], AJAR = 0.36;       // the mouth is sculpted open, so that it has an inside; the rig shuts it
const TORSO = [[-0.45, 0.6, 0.02, 0.03, 0.022], [-0.42, 0.6, 0.085, 0.1, 0.066], [-0.35, 0.603, 0.145, 0.165, 0.1], [-0.25, 0.605, 0.168, 0.198, 0.117, 1.85], [-0.12, 0.605, 0.158, 0.198, 0.125, 1.9], [0.02, 0.612, 0.146, 0.182, 0.123], [0.14, 0.625, 0.133, 0.152, 0.114], [0.25, 0.635, 0.112, 0.12, 0.104], [0.35, 0.628, 0.088, 0.1, 0.09], [0.425, 0.615, 0.056, 0.068, 0.06], [0.458, 0.62, 0.02, 0.03, 0.02]];
const NECK = [[-0.17, -0.01, 0.03, 0.04, 0.03], [-0.1, -0.005, 0.105, 0.14, 0.078], [0, 0, 0.138, 0.196, 0.112], [0.09, 0, 0.127, 0.178, 0.112], [0.18, 0, 0.108, 0.142, 0.104], [0.26, 0, 0.09, 0.112, 0.092], [0.32, 0, 0.045, 0.055, 0.05]];
const SKULL = [[-0.055, -0.005, 0.02, 0.025, 0.028], [-0.03, -0.004, 0.047, 0.055, 0.06], [0.015, 0, 0.05, 0.062, 0.074], [0.055, 0, 0.049, 0.062, 0.0735], [0.092, -0.003, 0.0455, 0.056, 0.0625], [0.125, -0.0105, 0.041, 0.048, 0.052], [0.155, -0.018, 0.0375, 0.0395, 0.0435, 2.2], [0.19, -0.022, 0.0355, 0.036, 0.04, 2.4], [0.222, -0.0245, 0.0335, 0.033, 0.0375, 2.5], [0.248, -0.0255, 0.029, 0.0295, 0.0325, 2.4], [0.263, -0.0255, 0.0175, 0.022, 0.023], [0.269, -0.0255, 0.005, 0.008, 0.008]];
const JAW = [[0.05, -0.046, 0.01, 0.016, 0.03], [0.09, -0.053, 0.014, 0.023, 0.045], [0.135, -0.0575, 0.0125, 0.021, 0.0395], [0.18, -0.058, 0.011, 0.018, 0.0335], [0.217, -0.0565, 0.0095, 0.0155, 0.028], [0.241, -0.055, 0.007, 0.0115, 0.02], [0.253, -0.054, 0.002, 0.004, 0.007]];

export function sculptWolf() {
  const s = new Sculpt(), H = frame([0, 0.8, -0.5], [0, -Math.sin(0.22), -Math.cos(0.22)]), J = frame(H.at(...HINGE), H.dir(Math.cos(AJAR), -Math.sin(AJAR))), NK = frame([0, 0.655, -0.285], [0, 0.42, -0.907]), T = frame([0, 0, 0], [0, 0, 1]), M = { mirror: true };
  s.bone('hips', null, [0, 0.69, 0.27]); s.bone('loin', 'hips', [0, 0.715, 0.08]); s.bone('chest', 'loin', [0, 0.72, -0.08]); s.bone('neck1', 'chest', NK.at(0.0, 0.02)); s.bone('neck2', 'neck1', NK.at(0.13, 0.01)); s.bone('head', 'neck2', H.at(-0.01, -0.01)); s.bone('jaw', 'head', J.o); s.bone('lip', 'head', H.at(0.17, -0.01));
  const tail = [[0, 0.665, 0.425], [0, 0.6, 0.49], [0, 0.5, 0.525], [0, 0.4, 0.545], [0, 0.315, 0.565]]; s.bone('tail', 'hips', tail[0]); s.bone('tail2', 'tail', tail[2]);
  s.bonePair('ear', 'head', H.at(0.012, 0.045, 0.043)); s.bonePair('eye', 'head', H.at(...EYE)); s.bonePair('lid', 'head', H.at(...EYE));
  s.bonePair('scap', 'chest', A.scap); s.bonePair('hum', 'scap', A.shoulder); s.bonePair('rad', 'hum', A.elbow); s.bonePair('mc', 'rad', A.carpus); s.bonePair('toe', 'mc', A.fetlock); s.bonePair('fem', 'hips', B.hip); s.bonePair('tib', 'fem', B.stifle); s.bonePair('mt', 'tib', B.hock); s.bonePair('htoe', 'mt', B.fetlock);

  loft(s, T, TORSO, { bone: along((x, y, z) => -z, ['chest', 'loin', 'hips'], [0.04, -0.17], [0.09, 0.08]), k: 0.045, tag: 'body', skin: 0.03 });
  loft(s, NK, NECK, { bone: along((x, y, z) => -NK.to(x, y, z)[0], ['chest', 'neck1', 'neck2', 'head'], [-0.01, -0.125, -0.265], [0.05, 0.05, 0.022]), k: 0.05, tag: 'neck', skin: 0.026 });

  // forelimb: straight and close together, the elbow tucked against the chest
  const fw = limb(['radR', 'mcR', 'toeR'], [A.carpus[1], A.fetlock[1]], [0.026, 0.016]), arm = { ...M, group: 'arm', tag: 'leg', skin: 0.014, bone: (x, y) => { const t = step(A.elbow[1] - 0.03, A.elbow[1] + 0.03, y), w = fw(x, y); for (const k in w) w[k] *= 1 - t; if (t) w.humR = t; return w; } }; s.link('arm', 0.06); const { shoulder: sh, elbow: e, carpus: c, fetlock: f } = A;
  s.cone(add(A.scap, [0.03, -0.03, 0]), add(sh, [0.002, 0.02, 0.02]), 0.05, 0.062, { ...M, bone: { chest: 0.45, scapR: 0.55 }, k: 0.07, oval: { axis: [1, 0, 0], k: 0.62 }, tag: 'body', skin: 0.03 }); s.ball(add(sh, [-0.006, 0, 0.012]), [0.05, 0.066, 0.06], { ...M, bone: { scapR: 0.4, humR: 0.6 }, k: 0.07, tag: 'body' });
  s.cone(add(A.scap, [0.056, -0.13, 0.045]), add(e, [0.002, 0.012, 0.012]), 0.062, 0.042, { ...M, bone: { scapR: 0.35, humR: 0.65 }, k: 0.06, oval: { axis: [1, 0, 0], k: 0.66 }, tag: 'body', skin: 0.026 });
  s.tube([[...add(e, [0, 0.03, 0.004]), 0.046], [...lerp3(e, c, 0.3), 0.036], [...lerp3(e, c, 0.68), 0.0285], [...add(c, [0, 0.004, -0.002]), 0.0275], [...lerp3(c, f, 0.5), 0.0245], [...f, 0.0255]], { ...arm, steps: 10, k: 0.02, oval: { axis: [1, 0, 0], k: 0.86 } }); s.ball(add(c, [0, 0, 0.018]), [0.012, 0.016, 0.0115], { ...arm, k: 0.014 });
  s.ball([0.026, 0.475, -0.33], [0.055, 0.075, 0.075], { ...M, bone: { chest: 0.7, humR: 0.3 }, k: 0.07, tag: 'body' }); paw(s, f, A.paw, arm, 'arm', 1.04);
  // hind limb: long shank, sharp hock, breeches down the back of the thigh
  const hw = limb(['tibR', 'mtR', 'htoeR'], [B.hock[1], B.fetlock[1]], [0.026, 0.016]), { hip: h, stifle: st, hock: hh, fetlock: hf } = B, thigh = (x, y) => { const t = step(st[1] + 0.01, st[1] + 0.15, y); return { femR: 1 - t * 0.55, hips: t * 0.55 }; };
  const gam = { ...M, group: 'gam', tag: 'leg', skin: 0.014, bone: (x, y) => { const t = step(st[1] - 0.06, st[1] + 0.015, y), w = hw(x, y); for (const k in w) w[k] *= 1 - t; if (t) { w.femR = t * 0.45; w.tibR = (w.tibR || 0) + t * 0.55; } return w; } }; s.link('gam', 0.055);
  s.ball(add(h, [-0.002, -0.012, 0]), [0.068, 0.085, 0.118], { ...M, bone: { hips: 0.75, femR: 0.25 }, k: 0.07, tag: 'body', skin: 0.03 }); s.cone(add(h, [0.008, -0.02, 0.005]), add(st, [-0.004, 0.012, 0.014]), 0.094, 0.062, { ...M, bone: thigh, k: 0.06, oval: { axis: [1, 0, 0], k: 0.64 }, tag: 'body', skin: 0.026 });
  s.cone(add(h, [0.004, -0.02, 0.075]), add(lerp3(st, hh, 0.42), [0.002, 0.01, 0.034]), 0.072, 0.036, { ...M, bone: thigh, k: 0.05, oval: { axis: [1, 0, 0], k: 0.62 }, tag: 'body', skin: 0.024 }); s.ball([0.076, st[1] + 0.055, st[2] - 0.045], [0.026, 0.06, 0.07], { ...M, bone: { loin: 0.4, hips: 0.3, femR: 0.3 }, k: 0.06, tag: 'body', skin: 0.03 });
  s.tube([[...add(st, [0, 0.01, 0.014]), 0.056], [...add(lerp3(st, hh, 0.4), [0, 0, 0.006]), 0.04], [...lerp3(st, hh, 0.78), 0.0275], [...add(hh, [0, 0.0, 0]), 0.0265], [...lerp3(hh, hf, 0.45), 0.0225], [...hf, 0.0245]], { ...gam, steps: 10, k: 0.02, oval: { axis: [1, 0, 0], k: 0.8 } }); s.cone(add(lerp3(st, hh, 0.5), [0, 0.012, 0.036]), add(hh, [0, 0.022, 0.022]), 0.013, 0.01, { ...gam, k: 0.02 });
  s.ball(add(hh, [0, 0.014, 0.02]), [0.0135, 0.02, 0.0145], { ...gam, k: 0.014 }); paw(s, hf, B.paw, gam, 'gam', 0.96);
  s.tube(tail.map((p, i) => [...p, [0.034, 0.045, 0.055, 0.047, 0.014][i]]), { bones: ['tail', 'tail', 'tail2', 'tail2', 'tail2'], k: 0.03, steps: 10, group: 'tail', tag: 'tail' }); s.link('tail', 0.035);

  // head
  const face = { ...M, bone: 'head', tag: 'head', skin: 0.009 }, lipW = (x, y, z) => { const t = step(0.12, 0.21, H.to(x, y, z)[0]) * 0.8; return { head: 1 - t, lip: t }; }, P = H.at;
  loft(s, H, SKULL, { bone: lipW, k: 0.016, tag: 'head', skin: 0.012 }); loft(s, J, JAW.map(([u, c, ...r]) => [u - HINGE[0], c - HINGE[1], ...r]), { bone: 'jaw', k: 0.01, group: 'jaw', tag: 'jaw', skin: 0.009 }); s.ball(J.at(0.115, -0.013), [0.0185, 0.0085, 0.08], { bone: 'jaw', group: 'jaw', tag: 'tongue', k: 0.004, skin: 0.004, rot: [-0.22 - AJAR, 0, 0] }); s.link('jaw', 0.008);
  s.ball(P(0.03, -0.026, 0.052), [0.036, 0.046, 0.055], { ...face, k: 0.03 }); s.ball(P(-0.012, -0.026, 0.06), [0.044, 0.074, 0.05], { ...face, bone: { head: 0.75, neck2: 0.25 }, k: 0.05, rot: [0.25, 0, 0] });      // cheek, and the ruff that frames it
  s.tube([[...P(0.02, -0.006, 0.07), 0.007], [...P(0.07, -0.01, 0.069), 0.0115], [...P(0.115, -0.016, 0.052), 0.0095], [...P(0.15, -0.022, 0.039), 0.006]], { ...face, k: 0.025 });
  s.tube([[...P(0.05, 0.034, 0.05), 0.006], [...P(0.095, 0.0325, 0.038), 0.0085], [...P(0.135, 0.016, 0.024), 0.006]], { ...face, k: 0.024 }); s.ball(P(0.112, 0.0155, 0.034), 0.0155, { ...face, k: 0.01 }); s.ball(P(...EYE), 0.0137, { ...M, op: 'cut', k: 0.003 });
  s.tube([[...P(0.145, -0.04, 0.0365), 0.0085], [...P(0.19, -0.0465, 0.0315), 0.0105], [...P(0.236, -0.0485, 0.021), 0.0105]], { ...face, bone: lipW, k: 0.014 });                                                  // upper lip
  s.ball(P(0.26, -0.0115, 0), [0.0175, 0.0132, 0.0155], { bone: 'lip', k: 0.007, tag: 'nose' }); s.cone(P(0.274, -0.011, 0.0095), P(0.258, -0.0155, 0.019), 0.0048, 0.0034, { ...M, op: 'cut', k: 0.002 }); s.cone(P(0.28, -0.0175, 0), P(0.272, -0.047, 0), 0.0018, 0.0018, { op: 'cut', k: 0.003 });
  s.part((x, y) => y, [0, -0.1, 0], 2, { op: 'cut', k: 0.003 });

  const detail = (x, y, z, t) => { let d = 0; if (t.body) d += t.body * 0.003 * fbm(x * 11, y * 11, z * 11, 2); if (t.neck) d += t.neck * 0.004 * fbm(x * 14, y * 14, z * 14, 2); if (t.leg) d += t.leg * 0.0008 * noise(x * 90, y * 20, z * 90); return d; };
  return { s, H, detail, ...finish(H, J, NK) };
}

/** Four close toes and a pad. Claws are added as separate spikes. */
function paw(s, f, p, o, group, k) {
  s.cone(f, [p[0], 0.034 * k, p[2] + 0.012 * k], 0.0245 * k, 0.029 * k, { ...o, k: 0.014 }); s.ball([p[0], 0.024 * k, p[2] + 0.012 * k], [0.038 * k, 0.024 * k, 0.038 * k], { ...o, k: 0.014, tag: 'paw' });
  for (const i of [-1.5, -0.5, 0.5, 1.5]) { const g = group + 't' + i, x = p[0] + i * 0.018 * k, z = p[2] - (Math.abs(i) < 1 ? 0.05 : 0.035) * k; s.link(g, 0.007); s.cone([p[0] + i * 0.0145 * k, 0.04 * k, p[2] - 0.006], [x, 0.018 * k, z], 0.0165 * k, 0.0155 * k, { ...o, k: 0.01, group: g, tag: 'paw', skin: 0.006 }); }
}
const claws = (p, k, bone, out, side) => { for (const i of [-1.5, -0.5, 0.5, 1.5]) out.push(...spike({ base: [(p[0] + i * 0.0185 * k) * side, 0.019 * k, p[2] - (Math.abs(i) < 1 ? 0.061 : 0.046) * k], dir: [0, -0.25, -1], len: 0.019 * k, r: 0.0036 * k, bend: 0.35, rgb: [0.03, 0.024, 0.02], tip: [0.055, 0.045, 0.038], extra: [0.9, 0, 0.4, MAT.horn], w: { [bone]: 1 }, seg: 5, rings: 3 })); };

const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const C = { back: [0.027, 0.0255, 0.0245], grey: [0.104, 0.098, 0.091], tan: [0.15, 0.124, 0.096], pale: [0.34, 0.315, 0.275], leg: [0.225, 0.192, 0.152], rust: [0.145, 0.1, 0.066], black: [0.022, 0.02, 0.019], nose: [0.012, 0.011, 0.0115], mouth: [0.2, 0.062, 0.055] };
function finish(H, J, NK) {
  const paint = ({ x, y, z, nx, ny, nz, tags: t, ao }) => {
    const X = Math.abs(x), n1 = fbm(x * 7, y * 7, z * 7, 3), n2 = fbm(x * 24 + 5, y * 16, z * 24, 3), n3 = noise(x * 70, y * 50, z * 70), leg = clamp((t.leg || 0) + (t.paw || 0)), neck = t.neck || 0, tail = t.tail || 0, head = clamp((t.head || 0) + (t.nose || 0) + (t.jaw || 0) + (t.tongue || 0));
    const top = step(0.6, 0.735, y + n1 * 0.05), low = step(0.56, 0.44, y + n1 * 0.05); let c = mix3(C.grey, C.back, top * (0.78 + 0.25 * n1)); c = mix3(c, C.tan, step(0.05, 0.5, n2) * 0.35 * (1 - top)); c = mix3(c, C.pale, low * 0.85); c = mix3(c, C.grey, Math.exp(-(((z + 0.12) / 0.035) ** 2)) * top * 0.45);       // pale saddle edge behind the shoulder
    let fur = 0.5 + 0.22 * step(0.0, -0.25, z) * top + 0.1 * low + 0.05 * n1 - 0.06 * step(0.1, 0.4, z), gloss = 0.02, mat = MAT.coat;
    const nv = NK.to(x, y, z)[1]; c = mix3(c, mix3(mix3(C.grey, C.back, step(0.02, 0.09, nv) * 0.75), C.pale, step(0, -0.08, nv + n1 * 0.03) * 0.75), neck); fur = mix(fur, 0.8 + 0.12 * step(0.02, 0.09, nv) + 0.08 * n1, neck);
    if (leg) { const fr = z < 0.02, up = step(fr ? 0.4 : 0.42, fr ? 0.3 : 0.27, y + n2 * 0.02), lc = mix3(mix3(C.leg, C.rust, step(-0.2, 0.7, nx * Math.sign(x)) * 0.35), C.back, step(-0.3, -0.9, nz) * (fr ? 0.42 : 0.12) * step(0.05, 0.2, y)); c = mix3(c, lc, leg * mix(0.5, 1, up)); fur = mix(fur, mix(0.34, 0.12, up), leg); c = mix3(c, [0.075, 0.055, 0.037], leg * step(0.09, 0.0, y + n1 * 0.03) * 0.5); }
    if (tail) { const tip = step(0.4, 0.33, y), spot = Math.exp(-(((y - 0.6) / 0.03) ** 2)) * step(0, 0.5, nz); let q = mix3(mix3(C.grey, C.tan, 0.35), C.back, step(-0.2, 0.7, nz) * 0.6); q = mix3(q, C.black, Math.max(tip * 0.9, spot * 0.8)); c = mix3(c, q, tail); fur = mix(fur, 0.88 - 0.25 * step(0.64, 0.68, y), tail); }
    if (head) {
      const [u, v] = H.to(x, y, z), w = X; let h = mix3(C.grey, C.back, step(0.005, 0.04, v) * step(0.13, 0.05, u) * 0.62 + 0.12 * n2); h = mix3(h, C.tan, step(0.09, 0.16, u) * step(-0.03, 0.0, v) * 0.55); h = mix3(h, C.back, step(0.016, 0.006, w) * step(0.1, 0.16, u) * step(-0.005, 0.01, v) * 0.45); h = mix3(h, C.pale, clamp(step(0.004, -0.024, v + n2 * 0.008) * 0.95 + step(0.115, 0.13, u) * step(0.165, 0.14, u) * step(0.018, 0.03, w) * 0.2));
      h = mix3(h, C.pale, Math.exp(-(((u - 0.1) / 0.014) ** 2 + ((v - 0.045) / 0.009) ** 2 + ((w - 0.03) / 0.014) ** 2)) * 0.75); h = mix3(h, C.back, step(0.013, 0.004, w) * step(0.02, 0.05, v) * step(0.12, 0.04, u) * 0.5);
      let hf = mix(0.26, 0.075, step(0.05, 0.17, u)); hf = mix(hf, 0.62, step(0.055, 0.0, u) * step(0.02, -0.03, v) * step(0.03, 0.06, w)); const er = Math.hypot(u - 0.112, (v - 0.0165) * 1.3), ring = step(0.0215, 0.0145, er) * step(0.018, 0.03, w); h = mix3(h, C.black, ring * 0.85); hf = mix(hf, 0.03, ring); h = mix3(h, C.black, step(0.006, 0.002, Math.abs(v - 0.004 + (u - 0.128) * 0.75)) * step(0.118, 0.126, u) * step(0.15, 0.135, u) * step(0.02, 0.03, w) * 0.5);
      const low = clamp((t.jaw || 0) + (t.tongue || 0)), nu = dot([nx, ny, nz], H.b), nj = dot([nx, ny, nz], J.b), gum = step(0.026, 0.019, w), roof = (1 - low) * step(-0.036, -0.045, v) * step(0.08, 0.11, u), nose = step(0.242, 0.249, u) * step(-0.031, -0.024, v);
      const inside = Math.max(low * step(0.25, 0.55, nj), roof * step(-0.25, -0.55, nu)) * gum * step(0.229, 0.217, u), lip = Math.max(low * step(-0.05, 0.3, nj), roof * step(0, -0.3, nu)) * (1 - inside);
      h = mix3(h, C.black, lip * 0.85); h = mix3(h, C.mouth, inside); h = mix3(h, C.nose, nose); hf *= 1 - Math.max(inside, nose, lip * 0.8); if (inside > 0.5) { mat = MAT.mouth; gloss = 0.6; } else if (nose > 0.5) { mat = MAT.skin; gloss = 0.75; } c = mix3(c, h, head); fur = mix(fur, hf, head);
    }
    const k = 1 + 0.22 * n3 + 0.2 * n2; return { rgb: c.map((q) => q * k), extra: [ao, clamp(fur), gloss, mat] };
  };
  const flow = (x, y, z, n, t) => {
    const f = [0, 0, 0], put = (d, w) => { if (w) for (let k = 0; k < 3; k++) f[k] += d[k] * w; }; put([x * 1.2, -0.3 - 0.5 * step(0.6, 0.48, y), 1], t.body || 0); put(norm(add(NK.a.map((q) => -q), [x * 5, -0.35 - 0.5 * step(0.66, 0.56, y), 0])), t.neck || 0); put([0, -1, 0.15], (t.leg || 0) + (t.paw || 0)); put([0, -1, 0.3], (t.tail || 0) * 1.5); put(add(H.a.map((q) => -q), [Math.sign(x) * 0.3, -0.15, 0]), (t.head || 0) + (t.nose || 0)); put(add(J.a.map((q) => -q), [Math.sign(x) * 0.2, -0.3, 0]), (t.jaw || 0) + (t.tongue || 0)); return f;
  };
  const isHead = (t) => (t.head || 0) + (t.jaw || 0) + (t.nose || 0) + (t.tongue || 0) > 0.5, isLeg = (t) => (t.leg || 0) + (t.paw || 0) > 0.5, lods = [[5600, 5600, 4200], [1500, 1700, 1500], [360, 660, 560]].map(([h, l, b]) => (m) => [{ test: (i) => isHead(m.tags[i]), tris: h }, { test: (i) => isLeg(m.tags[i]), tris: l }, { test: () => true, tris: b }]);
  const extras = (d) => {
    const out = [], P = H.at; for (const [side, q] of [['L', -1], ['R', 1]]) {
      if (d) out.push(...eye({ c: P(EYE[0], EYE[1], EYE[2] * q), out: [0.68 * q, 0.2, -0.7], nose: add(H.a, [0, -0.35, 0]), r: 0.0118, side, detail: d, fur: C.grey, rim: [0.012, 0.01, 0.01], open: [0.42, 0.34], corner: 1.05 }));
      out.push(...ear({ base: P(0.008, 0.034, 0.05 * q), dir: [0.36 * q, 1, 0.1], open: [0.42 * q, 0, -0.9], len: 0.096, wide: [[0, 0.036], [0.25, 0.041], [0.55, 0.035], [0.8, 0.021], [0.94, 0.01], [1, 0.002]], roll: [[0, 1.8], [0.3, 1.25], [1, 0.85]], back: mix3(C.grey, C.rust, 0.4), inner: [0.25, 0.205, 0.16], rim: C.back, bone: 'ear' + side, detail: d, fur: [0.14, 0.42], thick: 0.004, root: 0.02 }));
      if (d === 2) { const S = q; claws(A.paw, 1.04, 'toe' + side, out, S); claws(B.paw, 0.96, 'htoe' + side, out, S); const tooth = (u, v, w, len, r, up, bone) => out.push(...spike({ base: up > 0 ? J.at(u - HINGE[0], v - HINGE[1], w * q) : P(u, v, w * q), dir: (up > 0 ? J : H).dir(0, up, 0.12 * q), len, r, curl: H.a.map((x) => -x), bend: 0.25, flat: 0.8, rgb: [0.5, 0.42, 0.3], tip: [0.62, 0.55, 0.42], extra: [0.8, 0, 0.6, MAT.horn], w: { [bone]: 1 }, seg: 5, rings: 3 })); tooth(0.23, -0.038, 0.015, 0.0245, 0.0045, -1, 'head'); tooth(0.225, -0.056, 0.0138, 0.017, 0.0038, 1, 'jaw'); for (let i = 0; i < 5; i++) { const u = 0.209 - i * 0.0175; tooth(u, -0.045, 0.0185 + i * 0.0018, 0.0095, 0.0062, -1, 'head'); tooth(u - 0.008, -0.056, 0.0165 + i * 0.0018, 0.0075, 0.0042, 1, 'jaw'); } for (const w of [0.004, 0.0105]) { tooth(0.246, -0.043, w, 0.0085, 0.0032, -1, 'head'); tooth(0.237, -0.055, w, 0.006, 0.0028, 1, 'jaw'); } }
    } return out;
  };
  const cut = (v) => v.map((q) => +q.toFixed(4)), meta = { top: 0.77, feet: [[A.paw[0], A.paw[2]], [B.paw[0], B.paw[2]]], mouth: cut(H.at(0.248, -0.052)), chin: cut(H.at(0.19, -0.072)), eye: cut(H.at(...EYE)), eyeR: 0.0118, forehead: cut(H.at(0.06, 0.06)), tilt: 0.22, antler: null, belly: 0.43, length: 1.24 };
  return { paint, flow, limb: isLeg, lods, extras, meta };
}
