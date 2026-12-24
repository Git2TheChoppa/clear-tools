// Sculpts the goose.  node tools/bake-goose.mjs  -> js/actors/goosemesh.js
// Colour comes from rest-pose position in the shader (js/actors/goose.js), so the mesh only carries shape and tags: extra = [occlusion, neck, bill+feet, wing].
import { fileURLToPath } from 'node:url';
import { Sculpt, writePack } from './sdf.mjs';
const s = new Sculpt(), up = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
s.bone('body', null, [0, 0.42, 0.02]); s.bone('neck1', 'body', [0, 0.5, -0.215]); s.bone('neck2', 'neck1', [0, 0.625, -0.29]); s.bone('neck3', 'neck2', [0, 0.76, -0.295]); s.bone('head', 'neck3', [0, 0.885, -0.3]); s.bone('jaw', 'head', [0, 0.89, -0.335]); s.bone('tail', 'body', [0, 0.455, 0.27]);
s.bonePair('leg', 'body', [0.062, 0.31, 0.03]); s.bonePair('shin', 'leg', [0.068, 0.17, 0.055]); s.bonePair('foot', 'shin', [0.07, 0.03, 0.04]);
const trunk = (x, y, z) => { const t = up(0.2, 0.36, z), n = up(-0.19, -0.27, z) * up(0.44, 0.52, y); return { tail: t, neck1: n * 0.7, body: 1 - t - n * 0.7 }; };
// body: deep keel, flat back, tapering stern
s.ball([0, 0.415, 0.03], [0.128, 0.122, 0.265], { bone: trunk, k: 0.1, rot: [-0.08, 0, 0] }); s.ball([0, 0.425, -0.13], [0.112, 0.122, 0.135], { bone: trunk, k: 0.1 }); s.ball([0, 0.435, 0.22], [0.082, 0.07, 0.15], { bone: trunk, k: 0.09, rot: [-0.12, 0, 0] }); s.ball([0, 0.345, 0.05], [0.09, 0.06, 0.17], { bone: 'body', k: 0.09 });
s.ball([0, 0.457, 0.355], [0.06, 0.013, 0.1], { bone: 'tail', k: 0.04, rot: [-0.05, 0, 0], tag: 'tail' });
// folded wings lie along the flanks and cross over the rump
s.ball([0.1, 0.463, 0.03], [0.036, 0.086, 0.235], { bone: 'body', k: 0.03, group: 'wing', mirror: true, tag: 'wing', rot: [-0.1, 0.05, -0.32] }); s.cone([0.088, 0.487, 0.12], [0.022, 0.492, 0.43], 0.036, 0.009, { bone: trunk, k: 0.04, group: 'wing', mirror: true, tag: 'wing', oval: { axis: [0, 1, 0], k: 0.45 } }); s.link('wing', 0.012);
// the neck
s.tube([[0, 0.455, -0.175, 0.092], [0, 0.545, -0.262, 0.056], [0, 0.65, -0.296, 0.0415], [0, 0.77, -0.297, 0.0355], [0, 0.862, -0.294, 0.034], [0, 0.9, -0.302, 0.035]], { bones: ['body', 'neck1', 'neck2', 'neck2', 'neck3', 'head'], k: 0.05, tag: 'neck' });
s.ball([0, 0.912, -0.318], [0.0335, 0.0365, 0.054], { bone: 'head', k: 0.03, tag: 'neck' }); s.ball([0, 0.899, -0.31], [0.034, 0.028, 0.036], { bone: 'head', k: 0.025, tag: 'neck' });
// bill, upper and lower
s.cone([0, 0.911, -0.355], [0, 0.9, -0.432], 0.0205, 0.0105, { bone: 'head', k: 0.014, tag: 'bill', oval: { axis: [0, 1, 0], k: 0.78 } }); s.ball([0, 0.898, -0.436], [0.0105, 0.006, 0.0085], { bone: 'head', k: 0.008, tag: 'bill' });
s.cone([0, 0.893, -0.352], [0, 0.887, -0.427], 0.0148, 0.0088, { bone: 'jaw', k: 0.004, group: 'jaw', tag: 'bill', oval: { axis: [0, 1, 0], k: 0.55 } }); s.link('jaw', 0.002);
// legs and webbed feet
s.cone([0.058, 0.335, 0.035], [0.067, 0.185, 0.055], 0.044, 0.0165, { bone: 'legR', k: 0.05, group: 'leg', mirror: true, tag: 'thigh' }); s.cone([0.067, 0.185, 0.055], [0.07, 0.03, 0.04], 0.0125, 0.0105, { bone: 'shinR', k: 0.012, group: 'leg', mirror: true, tag: 'leg' }); s.link('leg', 0.05);
for (const [dx, dz] of [[-0.036, -0.078], [0.006, -0.094], [0.045, -0.072]]) s.cone([0.07, 0.022, 0.034], [0.07 + dx, 0.008, 0.034 + dz], 0.0085, 0.0062, { bone: 'footR', k: 0.01, group: 'leg', mirror: true, tag: 'leg' });
s.ball([0.074, 0.009, -0.004], [0.036, 0.0052, 0.044], { bone: 'footR', k: 0.01, group: 'leg', mirror: true, tag: 'leg' }); s.cone([0.07, 0.022, 0.042], [0.068, 0.012, 0.068], 0.007, 0.004, { bone: 'footR', k: 0.008, group: 'leg', mirror: true, tag: 'leg' });
const m = s.mesh({ res: 0.0062 }); const g = (t, n) => t[n] || 0; m.paint((v) => ({ rgb: [0.5, 0.5, 0.5], extra: [v.ao, g(v.tags, 'neck'), g(v.tags, 'bill') + g(v.tags, 'leg'), g(v.tags, 'wing')] }));
const lods = [await m.simplify(5200, { extraWeight: 0.6 }), await m.simplify(1100, { extraWeight: 0.6, error: 0.2 })]; const out = fileURLToPath(new URL('../js/actors/goosemesh.js', import.meta.url)); console.log(m.n, 'verts sculpted ->', lods.map((l) => l.idx.length / 3).join(' + '), 'triangles,', (writePack(out, { lods, bones: s.bones }) / 1024).toFixed(0), 'KB');
