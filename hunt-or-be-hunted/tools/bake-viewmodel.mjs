// Sculpts three things into js/actors/viewmodel/: the player's own snout (snout.js), a grey jay called Kevin (kevin.js) and an inflatable
// duck (duck.js).   node tools/bake-viewmodel.mjs [snout|kevin|duck]
import { Sculpt, writePack } from './sdf.mjs';
import { fbm2, noise2, smooth, clamp, lerp, RNG } from '../js/core/math.js';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const file = (name) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), `../js/actors/viewmodel/${name}.js`), wanted = (name) => !process.argv[2] || process.argv[2] === name;
const { hypot, abs, cos, sin, PI, max } = Math;
const report = (name, m, lods, bytes) => console.log(name, 'verts', m.n, 'tris', lods.map((q) => q.idx.length / 3).join(' '), 'kB', (bytes / 1024) | 0);

/** Smooth away the small steps a mesher leaves. hold(x, y, z) 0..1: how much of a place must stay as it is. */
function iron(m, hold, rounds) {
  const n = m.n, keep = Float32Array.from({ length: n }, (_, i) => hold(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])), sum = new Float32Array(n * 3), count = new Uint16Array(n);
  const relax = (a) => { sum.fill(0); count.fill(0); for (let t = 0; t < m.idx.length; t += 3) for (let e = 0; e < 3; e++) { const i = m.idx[t + e], j = m.idx[t + (e + 1) % 3]; count[i]++; count[j]++; for (let k = 0; k < 3; k++) { sum[i * 3 + k] += a[j * 3 + k]; sum[j * 3 + k] += a[i * 3 + k]; } } for (let i = 0; i < n; i++) if (count[i]) for (let k = 0; k < 3; k++) a[i * 3 + k] = lerp(sum[i * 3 + k] / count[i], a[i * 3 + k], keep[i]); };
  for (let r = 0; r < rounds; r++) relax(m.pos);
  const N = new Float32Array(n * 3), p = m.pos; for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = m.idx.subarray(t, t + 3).map((q) => q * 3), u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]), w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += w[k]; }
  for (let i = 0; i < n; i++) { const l = hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (l > 0) for (let k = 0; k < 3; k++) m.nor[i * 3 + k] = lerp(N[i * 3 + k] / l, m.nor[i * 3 + k], keep[i]); }
  for (let r = 0; r < rounds / 2; r++) relax(m.nor); for (let i = 0; i < n; i++) { const l = hypot(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) m.nor[i * 3 + k] /= l; }
}

// ---- snout ----
// Camera space: the eyes are at the origin and look down -Z. Anything that can never come into view is thrown away.
async function snout() {
  const s = new Sculpt();
  s.bone('head', null, [0, -0.2, 0]); s.bone('nose', 'head', [0, -0.4, -0.74]); s.bone('lip', 'nose', [0, -0.47, -0.84]); s.bonePair('nostril', 'nose', [0.085, -0.39, -0.9]);
  const lengthwise = (x, y, z) => { const t = smooth(-0.66, -0.86, z); return { head: 1 - t, nose: t }; };
  // Long bony bridge, waisted in the middle, that dips before it swells into the bulb of the nose. The proportions are pushed a little past
  // real life so that the nose and both nostrils read at a glance from above and behind.
  s.tube([[0, -0.2, 0.1, 0.11], [0, -0.243, -0.12, 0.106], [0, -0.297, -0.35, 0.09], [0, -0.337, -0.5, 0.08], [0, -0.38, -0.64, 0.08], [0, -0.415, -0.78, 0.104], [0, -0.445, -0.9, 0.1]], { oval: { axis: [0, 1, 0], k: 1.1 }, bone: lengthwise, k: 0.05, tag: 'bridge' });
  s.ball([0, -0.406, -0.862], [0.146, 0.104, 0.112], { bone: 'nose', k: 0.07, tag: 'bulb' });
  s.ball([0, -0.53, -0.89], [0.118, 0.078, 0.1], { bone: 'lip', k: 0.05, tag: 'lip' });
  // muscles that run down the face to the nostrils, and the soft hollow beside the nasal bone
  s.tube([[0.05, -0.17, -0.2, 0.022], [0.048, -0.262, -0.45, 0.014], [0.06, -0.33, -0.66, 0.016], [0.105, -0.365, -0.81, 0.024]], { bone: lengthwise, k: 0.06, mirror: true, tag: 'bridge' });
  s.tube([[0.098, -0.25, -0.2, 0.026], [0.088, -0.335, -0.5, 0.02], [0.122, -0.42, -0.78, 0.028]], { bone: lengthwise, k: 0.05, mirror: true, tag: 'cheek' });
  // nostrils: a fat outer wing, a deep comma-shaped opening, a rolled rim
  const N = [0.12, -0.352, -0.872], L = [-0.52, 0.2, -0.83], U = [0.6, 0.62, 0.5];       // centre, long axis of the slit, the way it faces
  const nrm = (v) => { const l = hypot(...v); return v.map((q) => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = nrm(L), w = nrm(cross(nrm(U), l)), u = nrm(cross(l, w)); const at = (a, b, c) => N.map((q, i) => q + l[i] * a + w[i] * b + u[i] * c);
  s.ball(at(-0.002, 0, -0.03), [0.056, 0.052, 0.066], { bone: 'nostrilR', k: 0.035, mirror: true, tag: 'wing', skin: 0.03 });
  const slit = (a) => { const c = cos((a / 12) * 2 * PI), q = sin((a / 12) * 2 * PI); return at(c * (c < 0 ? 0.052 : 0.036), q * (c < 0 ? 0.0245 * (1 + c * 0.5) : 0.0245), 0.022 - 0.01 * abs(c)); };
  s.tube(Array.from({ length: 13 }, (_, a) => [...slit(a), 0.0115]), { bone: 'nostrilR', k: 0.014, mirror: true, tag: 'rim', skin: 0.02, steps: 3 });
  s.tube([[...at(-0.05, 0, 0.024), 0.007], [...at(-0.026, 0, 0.014), 0.015], [...at(0.002, 0, 0.004), 0.0215], [...at(0.024, 0, 0.01), 0.017]], { op: 'cut', k: 0.008, mirror: true, steps: 4 });
  s.tube([[...at(0.004, 0, 0.0), 0.018], [...at(0.02, 0.004, -0.045), 0.017], [...at(0.0, 0.01, -0.085), 0.012]], { op: 'cut', k: 0.006, mirror: true, steps: 4 });
  // the groove down the middle
  s.tube([[0, -0.312, -0.93, 0.004], [0, -0.345, -0.965, 0.007], [0, -0.43, -0.985, 0.008], [0, -0.56, -0.988, 0.008]], { op: 'cut', k: 0.018 });

  const slitDist = (x, y, z) => { const p = [abs(x) - N[0], y - N[1], z - N[2]], d = (e) => p[0] * e[0] + p[1] * e[1] + p[2] * e[2]; return hypot(d(l) * 0.6, d(w), d(u) * 0.8); };
  /** 1 on bare nose leather, 0 on fur. The bare patch spans the nose from nostril to nostril and tapers back over the top, with a ragged border. */
  const leather = (x, y, z) => { const n = fbm2(x * 34 + 3, z * 30 + y * 22, 3) * 0.012; const rim = smooth(0.05, 0.036, slitDist(x, y, z) + n), pad = smooth(-0.79, -0.83, z + n * 1.6 + abs(x) * 0.3) * smooth(0.125, 0.1, abs(x) + n) * smooth(-0.6, -0.52, y); return clamp(Math.max(rim, pad)); };
  const detail = (x, y, z) => {
    const L1 = leather(x, y, z), d = slitDist(x, y, z);
    const fold = Math.sin(d * 420 + noise2(x * 40, z * 40) * 1.6) * smooth(0.068, 0.048, d) * smooth(0.028, 0.042, d) * 0.0009;      // creases ringing the nostrils
    return fold + noise2(x * 24 + 7, z * 24 + y * 9) * 0.0009 * (1 - L1) + noise2(x * 90, z * 90 + y * 70) * 0.0005 * L1;
  };
  const m = s.mesh({ res: 0.0065, detail });
  /** Out of sight below the bottom of the screen, even with the head thrown about. */
  const seen = (i) => { const y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; return y > (z > -0.3 ? -0.31 : z * 0.86 - 0.05); };
  { const k = []; for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = m.idx.subarray(i, i + 3); if (seen(a) || seen(b) || seen(c)) k.push(a, b, c); } m.idx = new Uint32Array(k); }
  iron(m, (x, y, z) => max(leather(x, y, z), smooth(0.055, 0.035, slitDist(x, y, z))), 14);      // under the hair; low sun would find every step

  m.paint(({ x, y, z, ny, ao, tags }) => {
    const L1 = leather(x, y, z), d = slitDist(x, y, z), n = fbm2(x * 16 + 5, z * 9, 4), hole = smooth(0.03, 0.014, d) * smooth(0.9, 0.5, ao);
    const back = smooth(-0.9, -0.25, z), side = smooth(0.35, -0.35, ny), dusty = smooth(-0.62, -0.86, z);
    let c = [0.071, 0.053, 0.041]; const mix = (b, t) => { c = c.map((q, i) => lerp(q, b[i], clamp(t))); };
    mix([0.036, 0.026, 0.02], smooth(0.055, 0.0, abs(x)) * smooth(-0.82, -0.5, z) * 0.7);          // dark stripe down the bridge
    mix([0.134, 0.107, 0.083], side * 0.6 + n * 0.25); mix([0.185, 0.152, 0.12], dusty * (0.6 + n * 0.4));   // greyer cheeks, pale muzzle
    mix([0.034, 0.027, 0.025], L1); mix([0.062, 0.038, 0.035], L1 * smooth(0.04, 0.02, d) * 0.6); mix([0.006, 0.004, 0.004], hole);
    const fur = L1 > 0.55 ? 0 : clamp((1 - L1) * lerp(0.32, 0.8, back) * (0.85 + 0.25 * n) + side * 0.15);
    return { rgb: c.map((q) => q * (1 + n * 0.22)), extra: [ao * (1 - hole * 0.7), fur, L1, hole] };
  });
  const whole = m.idx, furry = []; for (let i = 0; i < whole.length; i += 3) { const [a, b, c] = whole.subarray(i, i + 3); if (m.extra[a * 4 + 1] + m.extra[b * 4 + 1] + m.extra[c * 4 + 1] > 0.05) furry.push(a, b, c); }
  const hi = await m.simplify(8200, { error: 0.02, normalWeight: 0.55, colorWeight: 0.35 }), lo = await m.simplify(2600, { error: 0.05, normalWeight: 0.5, colorWeight: 0.3 });
  m.idx = new Uint32Array(furry); const coat = await m.simplify(3600, { error: 0.05, normalWeight: 0.4, colorWeight: 0.25 }), coatLo = await m.simplify(2200, { error: 0.06, normalWeight: 0.35, colorWeight: 0.2 });

  // whisker roots: on the sides and front of the nose and lip, sparse, pointing out and a little forward
  const r = new RNG(5), whiskers = []; const order = r.shuffle([...Array(m.n).keys()]);
  for (const i of order) { const [x, y, z] = m.pos.subarray(i * 3, i * 3 + 3), nn = m.nor.subarray(i * 3, i * 3 + 3); if (z > -0.8 || m.extra[i * 4 + 3] > 0.1 || slitDist(x, y, z) < 0.03 || abs(x) < 0.02) continue; const low = smooth(-0.4, -0.5, y); if (r.next() > 0.25 + 0.75 * low || y < -0.56 || nn[1] < -0.4) continue; if (whiskers.some((q) => hypot(q[0] - x, q[1] - y, q[2] - z) < 0.015)) continue; whiskers.push([x, y, z, ...nn].map((q) => +q.toFixed(4))); if (whiskers.length >= 54) break; }
  const lods = [hi, lo, coat, coatLo], bytes = writePack(file('snout'), { lods, bones: s.bones, meta: { whiskers, nostrils: [-1, 1].map((q) => at(0.004, 0, 0.03).map((v, i) => +(i ? v : v * q).toFixed(4))), facing: u.map((v) => +v.toFixed(3)) } }); report('snout', m, lods, bytes);
}

// ---- Kevin ----
// A Canada jay perched with his feet at the origin, facing -Z. True size: a hand and a half long, most of it fluff and tail.
async function kevin() {
  const s = new Sculpt(); s.bone('body', null, [0, 0.03, 0.01]); s.bone('head', 'body', [0, 0.112, -0.03]); s.bone('tail', 'body', [0, 0.058, 0.06]); s.bonePair('wing', 'body', [0.03, 0.1, 0.0]);
  s.ball([0, 0.074, 0.012], [0.041, 0.043, 0.06], { rot: [0.5, 0, 0], bone: 'body', k: 0.03, tag: 'body', skin: 0.012 }); s.ball([0, 0.09, -0.016], [0.036, 0.038, 0.035], { bone: 'body', k: 0.03, tag: 'body', skin: 0.012 });
  s.ball([0, 0.142, -0.038], [0.0285, 0.027, 0.0305], { bone: 'head', k: 0.012, tag: 'head', skin: 0.01 }); s.ball([0, 0.13, -0.05], [0.02, 0.015, 0.02], { bone: 'head', k: 0.014, tag: 'head', skin: 0.01 });
  s.cone([0, 0.1385, -0.06], [0, 0.1325, -0.097], 0.0082, 0.0014, { oval: { axis: [1, 0, 0], k: 0.8 }, bone: 'head', k: 0.004, tag: 'bill', skin: 0.004 });
  s.box([0, 0.03, 0.118], [0.0165, 0.003, 0.068], 0.003, { rot: [0.42, 0, 0], bone: 'tail', k: 0.016, tag: 'tail', skin: 0.012 });
  s.ball([0.036, 0.079, 0.028], [0.0125, 0.025, 0.056], { rot: [0.46, -0.1, 0.12], bone: 'wingR', k: 0.007, mirror: true, tag: 'wing', skin: 0.007 }); s.box([0.026, 0.044, 0.088], [0.0035, 0.008, 0.03], 0.0035, { rot: [0.5, 0.1, 0], bone: 'wingR', k: 0.01, mirror: true, tag: 'wing', skin: 0.007 });
  const m = s.mesh({ res: 0.0034, detail: (x, y, z, t) => ((t.bill || 0) + (t.tail || 0) > 0.4 ? 0 : noise2(x * 210, z * 100 + y * 80) * 0.0017 + noise2(x * 60 + 5, y * 60) * 0.0013) });
  m.paint(({ x, y, z, ny, tags, ao }) => {
    const n = noise2(x * 120, z * 70 + y * 90) * 0.5, wing = tags.wing || 0, tail = tags.tail || 0, head = tags.head || 0, bill = tags.bill || 0, back = smooth(0.05, 0.092, y + z * 0.55 + n * 0.006); let c = [0.25, 0.245, 0.232]; const mix = (b, t) => { c = c.map((q, i) => lerp(q, b[i], clamp(t))); };
    mix([0.07, 0.074, 0.084], back * (1 - head)); mix([0.5, 0.49, 0.455], smooth(0.4, 0.75, head)); mix([0.42, 0.41, 0.38], smooth(0.012, 0.004, abs(y - 0.112 - z * 0.3 + n * 0.004)) * 0.8 * (1 - wing));       // white face and collar
    mix([0.022, 0.024, 0.029], smooth(0.3, 0.6, head) * smooth(-0.057, -0.052, z - (y - 0.142) * 0.12 + n * 0.004) * smooth(0.136, 0.141, y + (z + 0.05) * 0.35 + n * 0.003));                                                      // slate cap pulled down over the nape
    mix([0.045, 0.048, 0.056], smooth(0.35, 0.65, max(wing, tail))); mix([0.24, 0.24, 0.24], wing * smooth(0.6, 0.95, sin((y * 0.7 + z * 0.8) * 760)) * 0.6); mix([0.4, 0.4, 0.39], tail * smooth(0.165, 0.176, z));
    mix([0.014, 0.013, 0.013], smooth(0.35, 0.6, bill)); return { rgb: c.map((q) => q * (1 + n * 0.25) * lerp(0.55, 1, ao)), extra: [ao, bill, 0, 0] };
  });
  const lods = [await m.simplify(2300, { error: 0.05, normalWeight: 0.6, colorWeight: 0.7 }), await m.simplify(380, { error: 0.2, normalWeight: 0.2, colorWeight: 0.5 })]; report('kevin', m, lods, writePack(file('kevin'), { lods, bones: s.bones }));
}

// ---- duck ----
// A child's swimming ring with ambitions. The ring lies flat round the origin, the duck looks along -Z.
async function duck() {
  const s = new Sculpt(); s.bone('ring', null, [0, 0, 0]); const R = 0.19, r = 0.086, ring = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 2 * PI; return [sin(a) * R, 0, -cos(a) * R * 1.06, r * (1 + 0.08 * cos(a))]; });
  s.tube(ring, { bone: 'ring', k: 0.03, steps: 3, tag: 'body' }); s.cone([0, 0.05, -0.215], [0, 0.17, -0.222], 0.068, 0.052, { bone: 'ring', k: 0.05, tag: 'body' }); s.ball([0, 0.232, -0.232], [0.077, 0.074, 0.082], { bone: 'ring', k: 0.03, tag: 'body' });
  s.ball([0, 0.226, -0.318], [0.036, 0.011, 0.034], { rot: [0.12, 0, 0], bone: 'ring', k: 0.008, tag: 'bill', skin: 0.004 }); s.ball([0, 0.207, -0.31], [0.029, 0.009, 0.026], { rot: [-0.2, 0, 0], bone: 'ring', k: 0.006, tag: 'bill', skin: 0.004 });
  s.cone([0, 0.03, 0.24], [0, 0.125, 0.305], 0.052, 0.014, { bone: 'ring', k: 0.05, tag: 'body' }); s.ball([0.225, 0.03, -0.01], [0.02, 0.045, 0.1], { rot: [0.25, 0, 0.35], bone: 'ring', k: 0.02, mirror: true, tag: 'wing', skin: 0.01 });
  // welded seams with the little puckers every pool toy has
  const m = s.mesh({ res: 0.0085, detail: (x, y, z, t) => { const a = Math.atan2(x, -z), q = hypot(x, z / 1.06), seam = y < 0.09 ? smooth(0.007, 0.0, abs(y)) : smooth(0.006, 0, abs(x)) * (t.bill ? 0 : 1); return seam * 0.004 * (q > R || y > 0.09 ? 1 : 0.6) - smooth(0.05, 0.012, y < 0.09 ? abs(y) : abs(x)) * (1 - seam) * (0.0016 + 0.0022 * max(0, sin(a * 58 + y * 40))) * (t.bill ? 0 : 1); } });
  m.paint(({ x, y, z, tags, ao }) => { const bill = smooth(0.4, 0.6, tags.bill || 0), wing = tags.wing || 0; let c = [0.83, 0.5, 0.014]; const mix = (b, t) => { c = c.map((q, i) => lerp(q, b[i], clamp(t))); }; mix([0.72, 0.36, 0.008], smooth(0.45, 0.6, wing) * 0.7); mix([0.78, 0.14, 0.008], bill); mix([0.12, 0.02, 0.004], bill * smooth(0.003, 0.0, abs(y - 0.2165 + (z + 0.31) * 0.05))); mix([0.3, 0.2, 0.06], smooth(0.2, 0.7, fbm2(x * 9, z * 9 + y * 5, 3)) * 0.3); return { rgb: c.map((q) => q * lerp(0.6, 1, ao)), extra: [ao, bill, 0, 0] }; });
  const lods = [await m.simplify(2600, { error: 0.04, normalWeight: 0.5, colorWeight: 0.5 }), await m.simplify(560, { error: 0.2, normalWeight: 0.3, colorWeight: 0.5 })]; report('duck', m, lods, writePack(file('duck'), { lods, bones: s.bones }));
}

if (wanted('snout')) await snout(); if (wanted('kevin')) await kevin(); if (wanted('duck')) await duck();
