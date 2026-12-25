// Sculpts every animal and writes js/actors/creatures/data/<kind>.js.
//   node tools/bake-creatures.mjs [bull cow calf wolf bear costume] [--res 0.007] [--out dir] [--keep dir]
// --keep dir stores the sculpted surface there and reuses it next time, so that only paint, coat and detail levels are redone.
// Shapes live in js/actors/creatures/sculpt/*.mjs. Each sculpt returns {s: Sculpt, detail, paint, flow, lods, extras, meta}.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { fileURLToPath } from 'node:url';
import { combCoat, reduce, join, tidy, writePack } from '../js/actors/creatures/sculpt/kit.mjs';
import { toMesh } from '../js/actors/creatures/sculpt/bits.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/actors/creatures'), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const SOURCE = { bull: 'moose', cow: 'moose', calf: 'moose', wolf: 'wolf', bear: 'bear', costume: 'costume' }, RES = { bull: 0.0075, cow: 0.0085, calf: 0.0055, wolf: 0.0051, bear: 0.0095, costume: 0.0095 };
const list = process.argv.slice(2).filter((a) => SOURCE[a]), out = arg('out', path.join(dir, 'data')); mkdirSync(out, { recursive: true });

for (const kind of list.length ? list : Object.keys(SOURCE)) {
  const t0 = Date.now(), mod = await import(path.join(dir, `sculpt/${SOURCE[kind]}.mjs`)), S = Object.values(mod).find((f) => typeof f === 'function' && f.name.startsWith('sculpt'))(kind), names = S.s.bones.map((b) => b.name);
  const res = +arg('res', RES[kind]), keep = arg('keep', ''), file = keep && path.join(keep, `${kind}-${res}.bin`); let m;
  if (file && existsSync(file)) m = Object.assign(Object.create(Object.getPrototypeOf(new S.s.constructor().ball([0, 0, 0], 0.1).mesh({ res: 0.05 }))), deserialize(readFileSync(file)));
  else { m = S.s.mesh({ res, detail: S.detail, minPart: 200 }); m.ao = m.extra.slice(); if (file) { const { s: _, ...plain } = m; writeFileSync(file, serialize(plain)); } } console.log(kind, m.n, 'vertices sculpted,', Date.now() - t0, 'ms');
  m.extra.set(m.ao); combCoat(m, S.flow, S.limb); m.paint(S.paint); console.log(kind, 'combed and painted,', Date.now() - t0, 'ms'); const lods = [];
  for (let i = 0; i < S.lods.length; i++) { const body = await reduce(m, S.lods[i](m)), bits = S.extras(2 - i), all = await tidy(bits.length ? join([body, toMesh(bits, names)]) : body); lods.push(all); console.log(`  lod${i}: ${all.idx.length / 3} triangles, ${all.n} vertices`); }
  console.log(kind, 'wrote', (writePack(path.join(out, `${kind}.js`), { lods, bones: S.s.bones, meta: S.meta }) / 1024).toFixed(0), 'KB in', Date.now() - t0, 'ms');
}
