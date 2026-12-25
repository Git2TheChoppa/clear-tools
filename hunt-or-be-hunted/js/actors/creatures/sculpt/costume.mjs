// Two men in a rented moose suit. Brown polyester over foam, a zip under the belly, one antler, eyes sewn on by somebody in a hurry.
// Metres, facing -Z, right side is +X.
import { Sculpt } from '../../../../tools/sdf.mjs';
import { clamp, mix, step, add, dot, cross, lerp3, norm, frame, loft, limb, along, noise, fbm } from './kit.mjs';
import { ear, MAT } from './bits.mjs';

// the man in front stands up, the man behind bends over and holds on
const FRONT = { hip: [0.105, 0.9, -0.42], knee: [0.112, 0.5, -0.475], ankle: [0.115, 0.105, -0.415], sole: [0.12, 0, -0.475] };
const BACK = { hip: [0.105, 0.88, 0.8], knee: [0.115, 0.49, 0.715], ankle: [0.115, 0.105, 0.805], sole: [0.12, 0, 0.745] };
const TORSO = [[-0.63, 1.12, 0.03, 0.04, 0.04], [-0.59, 1.12, 0.16, 0.2, 0.15], [-0.49, 1.13, 0.27, 0.33, 0.235], [-0.37, 1.14, 0.325, 0.42, 0.275, 2.2], [-0.2, 1.12, 0.3, 0.45, 0.29, 2.2], [0, 1.06, 0.235, 0.435, 0.285], [0.22, 1.02, 0.2, 0.425, 0.285], [0.42, 1.02, 0.225, 0.37, 0.285], [0.62, 1.04, 0.28, 0.34, 0.285], [0.8, 1.04, 0.27, 0.34, 0.27], [0.94, 1.02, 0.2, 0.3, 0.22], [1.02, 1, 0.1, 0.18, 0.13], [1.05, 0.98, 0.03, 0.05, 0.04]];
const NECK = [[-0.1, 0, 0.04, 0.05, 0.05], [-0.04, 0, 0.18, 0.19, 0.17], [0.06, 0, 0.195, 0.2, 0.185], [0.2, 0, 0.165, 0.165, 0.16], [0.34, 0, 0.145, 0.142, 0.14], [0.48, 0, 0.135, 0.132, 0.132], [0.6, 0, 0.1, 0.1, 0.1], [0.64, 0, 0.03, 0.03, 0.03]];
const HEAD = [[-0.135, 0, 0.03, 0.03, 0.04], [-0.105, 0, 0.09, 0.1, 0.1], [-0.02, 0, 0.135, 0.14, 0.142], [0.08, 0, 0.135, 0.135, 0.14], [0.2, -0.005, 0.105, 0.112, 0.116], [0.3, -0.012, 0.1, 0.108, 0.11], [0.4, -0.02, 0.118, 0.13, 0.132, 2.3, 2.2], [0.48, -0.026, 0.118, 0.135, 0.135, 2.3, 2.2], [0.54, -0.03, 0.092, 0.112, 0.112, 2.2], [0.58, -0.034, 0.05, 0.062, 0.062], [0.595, -0.036, 0.015, 0.02, 0.02]];

export function sculptCostume() {
  const s = new Sculpt(), T = frame([0, 0, 0], [0, 0, 1]), NK = frame([0, 1.28, -0.42], [0, 0.77, -0.638]), H = frame([0, 1.785, -0.79], [0, -Math.sin(0.4), -Math.cos(0.4)]), M = { mirror: true };
  s.bone('hips', null, [0, 0.98, 0.76]); s.bone('loin', 'hips', [0, 1.06, 0.24]); s.bone('chest', 'loin', [0, 1.12, -0.28]); s.bone('neck1', 'chest', NK.at(0.03)); s.bone('neck2', 'neck1', NK.at(0.32)); s.bone('head', 'neck2', H.at(-0.03, -0.03)); s.bone('flop', 'head', H.at(0, 0.11, 0.075)); s.bone('tail', 'hips', [0, 1.12, 1.03]); s.bonePair('ear', 'head', H.at(-0.03, 0.08, 0.1));
  for (const [n, L, up] of [['f', FRONT, 'chest'], ['b', BACK, 'hips']]) { s.bonePair(n + 'Thigh', up, L.hip); s.bonePair(n + 'Shin', n + 'Thigh', L.knee); s.bonePair(n + 'Boot', n + 'Shin', L.ankle); }
  const spine = along((x, y, z) => -z, ['chest', 'loin', 'hips'], [0.0, -0.5], [0.22, 0.2]), throat = along((x, y, z) => -NK.to(x, y, z)[0], ['chest', 'neck1', 'neck2', 'head'], [-0.03, -0.3, -0.54], [0.07, 0.09, 0.05]);
  loft(s, T, TORSO, { bone: spine, k: 0.06, tag: 'suit', skin: 0.05 }); loft(s, NK, NECK, { bone: throat, k: 0.08, tag: 'suit', skin: 0.04 }); loft(s, H, HEAD, { bone: 'head', k: 0.05, tag: 'mask', skin: 0.02 });
  s.ball([0, 0.665, 0.16], [0.22, 0.075, 0.34], { bone: 'loin', k: 0.12, tag: 'suit', skin: 0.05 });                                                        // nobody is holding up the middle

  for (const [n, L, up, wash] of [['f', FRONT, 'chest', 1], ['b', BACK, 'hips', 0.96]]) {
    const cloth = { ...M, group: n + 'sleeve', tag: 'suit', skin: 0.03, bone: (x, y) => { const t = step(0.66, 0.95, y); return { [n + 'ThighR']: 1 - t, [up]: t }; } }; s.link(n + 'sleeve', 0.09);
    s.cone(add(L.hip, [0.02, -0.02, 0]), [L.hip[0] + 0.022, 0.565, mix(L.hip[2], L.knee[2], 0.8)], 0.165, 0.128, { ...cloth, k: 0.05 }); s.ball([L.hip[0] + 0.022, 0.57, mix(L.hip[2], L.knee[2], 0.8)], [0.142, 0.042, 0.146], { ...cloth, k: 0.03 });      // sleeve ending in a baggy cuff
    const jean = { ...M, group: n + 'leg', tag: 'jean' + n, skin: 0.012, bone: limb([n + 'ThighR', n + 'ShinR', n + 'BootR'], [L.knee[1], L.ankle[1] - 0.01], [0.05, 0.025]) }, j = (p, q, t, r, dz = 0) => [...add(lerp3(p, q, t), [0, 0, dz]), r * wash]; s.link(n + 'leg', 0.006);
    s.tube([j(L.hip, L.knee, 0.45, 0.09), j(L.hip, L.knee, 0.8, 0.082), j(L.knee, L.ankle, 0.02, 0.076, -0.006), j(L.knee, L.ankle, 0.35, 0.074, 0.008), j(L.knee, L.ankle, 0.68, 0.071), j(L.knee, L.ankle, 0.86, 0.076, -0.004)], { ...jean, steps: 9, k: 0.02 });
    const boot = { ...M, group: n + 'boot', tag: 'boot' + n, skin: 0.008, bone: n + 'BootR' }, a = L.ankle, z = L.sole[2]; s.link(n + 'boot', 0.004);
    s.cone([a[0], 0.19, a[2] + 0.004], [a[0], 0.08, a[2] + 0.004], 0.055, 0.054, { ...boot, k: 0.02 }); s.ball([a[0], 0.062, a[2] + 0.014], [0.046, 0.052, 0.062], { ...boot, k: 0.02 }); s.cone([a[0], 0.088, a[2] - 0.03], [L.sole[0] + 0.004, 0.056, z - 0.075], 0.05, 0.045, { ...boot, k: 0.03, oval: { axis: [1, 0, 0], k: 0.95 } }); s.ball([L.sole[0] + 0.005, 0.05, z - 0.085], [0.0515, 0.043, 0.067], { ...boot, k: 0.02 });
    s.cone([a[0], 0.017, a[2] + 0.018], [L.sole[0] + 0.005, 0.017, z - 0.092], 0.05, 0.057, { ...boot, tag: 'sole', group: n + 'sole', oval: { axis: [0, 1, 0], k: 0.3 } }); s.link(n + 'sole', 0.008);
  }
  // the antler: a foam mitten on a wire that gave up. The other one was lost at a wedding
  const foam = { bone: 'flop', group: 'foam', tag: 'foam', k: 0.035, skin: 0.01 }, R = H.at(0, 0.115, 0.075), at = (x, y, z) => add(R, [x, y, z]), flat = { axis: [0.35, 0.72, 0.6], k: 0.42 }; s.link('foam', 0.012);
  s.tube([[...at(-0.01, -0.03, 0), 0.03], [...at(0.05, 0.07, 0.01), 0.032], [...at(0.14, 0.12, 0), 0.05], [...at(0.235, 0.085, -0.02), 0.075]], { ...foam, steps: 7 }); s.ball(at(0.28, 0.05, -0.035), [0.12, 0.05, 0.12], { ...foam, rot: [0.45, 0, -0.5] });
  for (const [x, y, z, r] of [[0.4, -0.05, 0.06, 0.036], [0.435, -0.085, -0.04, 0.038], [0.4, -0.06, -0.14, 0.036], [0.31, 0.015, -0.21, 0.034], [0.2, 0.06, -0.17, 0.03]]) s.cone(at(0.27, 0.05, -0.04), at(x, y, z), 0.05, r, { ...foam, oval: flat });
  s.ball(H.at(0, 0.128, -0.078), [0.036, 0.018, 0.036], { bone: 'head', group: 'stub', tag: 'stub', k: 0.01 }); s.link('stub', 0.006);
  s.tube([[0, 1.115, 1.02, 0.03], [0, 1.05, 1.085, 0.026], [0, 0.93, 1.1, 0.022], [0, 0.86, 1.095, 0.034], [0, 0.8, 1.095, 0.016]], { bone: 'tail', group: 'tail', tag: 'tail', k: 0.02, steps: 6 }); s.link('tail', 0.012);
  s.part((x, y) => y, [0, -0.2, 0], 3, { op: 'cut', k: 0.002 });

  /** Cloth: broad sags across the middle, strain folds over the shoulders, rings where a sleeve bunches up. Round ridges, sharp valleys, no two alike. */
  const fold = (q, k) => (Math.abs(Math.sin(q)) - 0.6) * (0.25 + 0.75 * step(-0.35, 0.5, k));
  const detail = (x, y, z, t) => {
    const X = Math.abs(x); let d = 0; const suit = (t.suit || 0);
    if (suit) { const mid = Math.exp(-(((z - 0.2) / 0.36) ** 2)) * step(1.6, 1.2, y), low = step(0.8, 0.62, y), [u] = NK.to(x, y, z), w = noise(x * 5, y * 4, z * 5); d += suit * (0.024 * mid * fold((y + 1.05 * (z - 0.2) ** 2) * 19 + 2.6 * w, noise(x * 4 + 3, y * 5, z * 4)) + 0.013 * fbm(x * 4 + z * 2, y * 6, z * 4.5, 2) + 0.016 * low * fold(y * 42 + 3.4 * noise(x * 7, y * 5, z * 7), noise(x * 8, y * 9, z * 8 + 5))); if (y > 1.32 && z < -0.4) d += suit * 0.016 * fold(u * 26 + 3 * w, noise(x * 7 + 9, y * 6, z * 7)); if (y > 0.7) d -= suit * 0.007 * Math.exp(-((X / 0.008) ** 2)) * step(-0.2, 0.3, y - 0.9); }
    if (t.mask) { const [u] = H.to(x, y, z); d += t.mask * (0.004 * fbm(x * 8, y * 8, z * 8, 2) - 0.007 * Math.exp(-(((u - 0.335) / 0.008) ** 2)) - 0.006 * Math.exp(-((X / 0.007) ** 2))); }
    const jean = (t.jeanf || 0) + (t.jeanb || 0); if (jean) d += jean * (0.0045 * noise(x * 14, y * 34, z * 14) * (0.4 + 0.9 * step(0.36, 0.16, y) + 0.5 * step(0.09, 0.0, Math.abs(y - 0.5))) + 0.003 * noise(x * 26, y * 12, z * 26)); if (t.foam) d += t.foam * 0.003 * fbm(x * 12, y * 12, z * 12, 2); return d;
  };
  return { s, H, detail, ...finish(s, H, NK, spine, throat) };
}

const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const C = { suit: [0.142, 0.093, 0.061], worn: [0.205, 0.148, 0.104], belly: [0.27, 0.205, 0.142], muzzle: [0.24, 0.175, 0.12], stain: [0.05, 0.034, 0.023], foam: [0.36, 0.25, 0.115], thread: [0.42, 0.36, 0.26], denim: [[0.036, 0.055, 0.105], [0.085, 0.115, 0.17]], boot: [[0.215, 0.13, 0.062], [0.066, 0.04, 0.025]], sole: [0.018, 0.016, 0.015], black: [0.011, 0.01, 0.01] };
function finish(s, H, NK, spine, throat) {
  const paint = ({ x, y, z, nx, ny, nz, tags: t, ao }) => {
    const n1 = fbm(x * 4, y * 4, z * 4, 3), n2 = fbm(x * 15, y * 15, z * 15, 3), mask = t.mask || 0; let c = mix3(C.suit, C.worn, step(0.1, 0.6, n1) * 0.4 + step(0.45, 0.9, ao) * step(0.4, 1, ny) * 0.25), gloss = 0.05;
    c = mix3(c, C.belly, step(-0.45, -0.75, ny) * step(0.78, 0.7, y) * step(-0.36, -0.3, z) * step(0.68, 0.62, z) * 0.85); c = mix3(c, C.stain, step(0.35, 0.6, fbm(x * 3 + 9, y * 3, z * 3, 3)) * 0.6 + step(0.68, 0.55, y) * 0.35); if (y < 0.6 && ny < -0.6) c = mix3(c, C.black, 0.85 * (t.suit || 0));
    if (mask) { const [u] = H.to(x, y, z); c = mix3(c, mix3(C.muzzle, C.worn, step(0.2, 0.6, n1) * 0.4), mask * step(0.325, 0.34, u)); }
    for (const [i, k] of [[0, 'f'], [1, 'b']]) { const j = t['jean' + k] || 0, b = t['boot' + k] || 0; if (j) { const fade = step(0.62, 0.3, Math.abs(y - 0.5) * 6) * step(-0.2, -0.8, nz) * 0.6; c = mix3(c, mix3(C.denim[i].map((q) => q * (1 + 0.35 * n2)), [0.17, 0.2, 0.25], fade + 0.18 * step(0.2, 0.7, n2)), j); c = mix3(c, C.stain, j * step(0.3, 0.17, y) * 0.5); } if (b) { c = mix3(c, mix3(C.boot[i], C.stain, clamp(step(0.1, 0.03, y) * 0.55 + step(0, 0.6, n2) * 0.45)), b); gloss = mix(gloss, 0.14, b); } }
    if (t.sole > 0.5) { c = C.sole; gloss = 0.1; } if (t.foam) c = mix3(c, mix3(C.foam, [0.23, 0.15, 0.07], step(0, 0.6, n1) * 0.6), t.foam); if (t.stub > 0.4) c = [0.3, 0.24, 0.15]; if (t.tail > 0.5) c = mix3(C.suit, C.black, step(0.9, 0.87, y) * 0.85);
    return { rgb: c.map((q) => q * (1 + 0.14 * n2) * mix(0.72, 1, ao)), extra: [ao, 0, gloss, MAT.cloth] };
  };
  const flow = (x, y, z, n, t) => (t.mask ? H.a.map((q) => -q) : y < 0.65 ? [0, -1, 0.02] : [0, -0.4, 1]), isLeg = (t) => ['jeanf', 'jeanb', 'bootf', 'bootb', 'sole'].reduce((a, k) => a + (t[k] || 0), 0) > 0.5, isHead = (t) => (t.mask || 0) + (t.foam || 0) + (t.stub || 0) > 0.5;
  const lods = [[4200, 5200, 6000], [1200, 1700, 1600], [300, 620, 420]].map(([h, l, b]) => (m) => [{ test: (i) => isHead(m.tags[i]), tris: h }, { test: (i) => isLeg(m.tags[i]), tris: l }, { test: () => true, tris: b }]);

  // ---------- things sewn on: laid onto the finished surface by following the distance field ----------
  const grad = (p) => { const e = 0.004, d = (a, b, c) => s.dist(p[0] + a, p[1] + b, p[2] + c); return norm([d(e, 0, 0) - d(-e, 0, 0), d(0, e, 0) - d(0, -e, 0), d(0, 0, e) - d(0, 0, -e)]); };
  const lay = (p, lift) => { let q = p; for (let i = 0; i < 14; i++) q = add(q, grad(q), -s.dist(...q) * 0.8); const n = grad(q); return { p: add(q, n, lift), n }; };
  const weights = (p) => (H.to(...p)[0] > -0.06 && p[1] > 1.5 ? { head: 1 } : p[1] > 1.36 && p[2] < -0.42 ? throat(...p) : spine(...p));
  const look = (rgb, gloss = 0.05, mat = MAT.cloth) => ({ rgb, extra: [1, 0, gloss, mat] });
  /** Thread along a path of rough points: one dash per stitch. */
  const sew = (path, out, { gap = 0.026, long = 0.013, wide = 0.0024, rgb = C.thread, across = 0 } = {}) => {
    let left = 0; for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], l = Math.hypot(...add(b, a, -1)), d = norm(add(b, a, -1)); for (let q = left; q < l; q += gap) { const c = lay(add(a, d, q), 0.003), e = norm(cross(c.n, d)), f = across ? norm(add(d, e, 1.1)) : d, g = norm(cross(c.n, f)), w = weights(c.p), v = (j, k) => ({ p: add(add(c.p, f, j * long * 0.5), g, k * wide), n: norm(add(c.n, g, k * 0.5)), ...look(rgb, 0.12), w }); out.push({ v: [v(-1, -1), v(1, -1), v(1, 1), v(-1, 1)], t: [[0, 1, 2], [0, 2, 3]] }); left = q + gap - l; } }
  };
  /** A piece of felt or tape: grid of nu x nv laid on the surface around c. shade(u, v) -> look. */
  const piece = (c, ex, ey, nu, nv, lift, shade, out, w0) => { const v = [], t = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * 2 - 1, b = (j / nv) * 2 - 1, q = shade(a, b); if (!q) { v.push(null); continue; } const m = q.at || [a, b], o = lay(add(add(c, ex, m[0]), ey, m[1]), q.lift ?? lift); v.push({ p: o.p, n: o.n, ...q, w: w0 || weights(o.p) }); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; t.push([a, a + 1, a + nu + 1], [a + 1, a + nu + 2, a + nu + 1]); } out.push({ v, t }); };
  /** Square grid bent into an ellipse. */
  const round = (a, b) => [a * Math.sqrt(1 - (b * b) / 2), b * Math.sqrt(1 - (a * a) / 2)];
  const ring = (F, u, r, n = 40, from = 0, to = 6.2832) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return F.at(u, Math.cos(a) * r, Math.sin(a) * r); });

  const extras = (d) => {
    const out = [], P = H.at, felt = look([0.62, 0.58, 0.5]), head = { head: 1 };
    // button eyes on felt, the right one lower than the left. Both slightly surprised
    for (const [side, q, u, v, r] of [['L', -1, 0.1, 0.055, 0.041], ['R', 1, 0.085, 0.022, 0.044]]) {
      const c = lay(P(u, v, 0.135 * q), 0), ex = norm(add(H.a, c.n, -dot(H.a, c.n))), ey = cross(c.n, ex), k = d ? 10 : 3; piece(c.p, ex.map((x) => x * r * 1.05), ey.map((x) => x * r * 1.25), k, k, 0.003, (a, b) => ({ ...felt, at: round(a, b) }), out, head);
      const n = [4, 9, 16][d], m = [2, 4, 7][d], g = { v: [], t: [] }, o = add(add(c.p, ex, 0.006), ey, -0.012 * Math.sign(ey[1])); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const th = (j / m) * 1.57, ph = (i / n) * 6.2832, x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th); g.v.push({ p: add(add(add(o, ex, x * r * 0.62), ey, y * r * 0.62), c.n, 0.004 + z * r * 0.3), n: norm(add(add(c.n.map((e) => e * z * 1.8), ex, x), ey, y)), ...look(C.black, 0.95, MAT.skin), w: head }); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; g.t.push([a, a + n + 1, a + 1], [a + 1, a + n + 1, a + n + 2]); } out.push(g);
      const flop = side === 'L' ? [0.82 * q, 0.42, 0.3] : [0.86 * q, -0.32, 0.22], leaf = ear({ base: P(-0.045, 0.07, 0.1 * q), dir: flop, open: [0.3 * q, -0.2, -0.95], len: 0.23, wide: [[0, 0.03], [0.2, 0.052], [0.5, 0.062], [0.8, 0.036], [1, 0.004]], roll: [[0, 1.5], [0.3, 0.9], [1, 0.4]], back: C.suit, inner: C.muzzle, rim: C.suit, bone: 'ear' + side, detail: d, fur: [0, 0], thick: 0.009, bend: side === 'L' ? 0.1 : -0.35 }); for (const l of leaf) for (const v of l.v) v.extra = [v.extra[0], 0, 0.04, MAT.cloth]; out.push(...leaf);
      if (d) { const nose = lay(P(0.545, 0.012, 0.058 * q), 0), nx = norm(cross(nose.n, [0, 1, 0])), ny = cross(nx, nose.n); piece(nose.p, nx.map((x) => x * 0.026), ny.map((x) => x * 0.036), 6, 6, 0.004, (a, b) => ({ ...look(C.black), at: round(a, b) }), out, head); }
    }
    if (d) {
      // gauze the front man looks through, and a mouth somebody drew with black tape
      const g = NK.at(0.36, -0.14, 0), up = NK.a, col = (a, b) => look((Math.round((a + 1) * 6) + Math.round((b + 1) * 4)) % 2 ? [0.02, 0.018, 0.017] : [0.007, 0.007, 0.007]); piece(g, [0.098, 0, 0], up.map((x) => x * 0.045), 12, 8, 0.005, (a, b) => ({ ...col(a, b), at: round(a, b) }), out);
      const N = 22, mouth = { v: [], t: [] }; for (let i = 0; i <= N; i++) { const a = (i / N) * 2 - 1, x = Math.sin(a * 1.45) * 0.14, u = 0.57 - 0.24 * Math.abs(a) ** 1.7, v = -0.078 + 0.03 * (Math.abs(a) ** 2.2) * (a > 0 ? 1.7 : 0.7), o = lay(P(u, v, x), 0.004), e = norm(cross(o.n, a > 0 ? norm(H.dir(-0.4, 0, 1)) : norm(H.dir(0.4, 0, 1)))); for (const k of [-1, 1]) mouth.v.push({ p: add(o.p, e, k * 0.0055), n: o.n, ...look(C.black, 0.12), w: head }); if (i) mouth.t.push([i * 2 - 2, i * 2 - 1, i * 2], [i * 2 - 1, i * 2 + 1, i * 2]); } out.push(mouth);
      // a repair in the wrong colour
      const c = lay([0.29, 1.08, 0.5], 0), px = norm(cross([0, 1, 0], c.n)), py = cross(c.n, px); piece(c.p, px.map((x) => x * 0.085), py.map((x) => x * 0.07), 8, 7, 0.004, () => look([0.17, 0.045, 0.04]), out); if (d === 2) sew([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => add(add(c.p, px, a * 0.078), py, b * 0.063)), out, { gap: 0.017, across: 1, rgb: [0.5, 0.46, 0.36] });
      // zip: tape, teeth, and a pull tab that never goes all the way
      const zip = { v: [], t: [] }, Z0 = -0.3, Z1 = 0.7, n = d === 2 ? 64 : 24; for (let i = 0; i <= n; i++) { const z = mix(Z0, Z1, i / n), o = lay([0, 0.55, z], 0.003); for (const x of [-0.021, 0.021]) { const e = lay([x, 0.55, z], 0.003); zip.v.push({ p: e.p, n: o.n, ...look([0.03, 0.026, 0.024]), w: spine(...e.p) }); } if (i) zip.t.push([i * 2 - 2, i * 2 - 1, i * 2], [i * 2 - 1, i * 2 + 1, i * 2]); } out.push(zip);
      for (let i = 0; i < n * (d === 2 ? 2 : 1); i++) { const z = mix(Z0, Z1, (i + 0.5) / (n * (d === 2 ? 2 : 1))), o = lay([0, 0.55, z], 0.007), q = i & 1 ? 1 : -1, w = spine(...o.p), v = (a, b) => ({ p: add(o.p, [q * a, 0, b]), n: norm(add(o.n, [q * (a - 0.003) * 60, 0, b * 90])), ...look([0.42, 0.4, 0.36], 0.6, MAT.skin), w }); out.push({ v: [v(-0.003, -0.0045), v(0.009, -0.0045), v(0.009, 0.0045), v(-0.003, 0.0045)], t: [[0, 1, 2], [0, 2, 3]] }); }
    }
    if (d === 2) {
      const back = []; for (let z = -0.34; z < 1.0; z += 0.05) back.push([0, 1.6, z]); sew(back.map((p) => { let y = 1.6; while (s.dist(0, y, p[2]) > 0.004) y -= 0.004; return [0, y, p[2]]; }).map((p) => add(p, [0.012, 0, 0])), out);
      sew(ring(NK, 0.03, 0.2), out); sew(ring(H, 0.347, 0.12), out); const brow = []; for (let u = -0.05; u < 0.33; u += 0.03) brow.push(P(u, 0.16, 0.01)); sew(brow, out);
      for (let i = 0; i < 7; i++) { const a = i * 0.9, b = P(0, 0.142, -0.078), q = norm([Math.cos(a), 1.2 + 0.4 * Math.sin(i * 3), Math.sin(a)]), e = add(b, [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02]), f = add(e, q, 0.045 + 0.01 * (i % 3)), v = (p, x) => ({ p: add(p, [x, 0, x]), n: [0, 1, 0], ...look(C.foam), w: head }); out.push({ v: [v(e, -0.0012), v(e, 0.0012), v(f, 0.0006), v(f, -0.0006)], t: [[0, 1, 2], [0, 2, 3]] }); }        // loose threads
    }
    return out;
  };
  const cut = (v) => v.map((q) => +q.toFixed(4)), meta = { top: 1.46, feet: [[FRONT.sole[0], FRONT.sole[2]], [BACK.sole[0], BACK.sole[2]]], mouth: cut(H.at(0.55, -0.1)), chin: cut(H.at(0.45, -0.16)), eye: cut(H.at(0.1, 0.05, 0.13)), eyeR: 0.02, forehead: cut(H.at(0.05, 0.14)), tilt: 0.4, antler: null, belly: 0.6, length: 2.35 };
  return { paint, flow, lods, extras, meta };
}
