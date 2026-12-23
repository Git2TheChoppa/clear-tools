// Seam-aware triangle reduction with meshoptimizer (npm, MIT; development only). MESHOPT = folder of the package.
// stdin: JSON { pos: [x,y,z...], attr: [nx,ny,nz,u,v...], jobs: [{ idx: [...], target: <triangles>, err }] } -> stdout: [[...indices], ...]. Borders of every job stay where they are.
import { pathToFileURL } from 'node:url'; import { readFileSync } from 'node:fs'; import path from 'node:path';
const { MeshoptSimplifier: S } = await import(pathToFileURL(path.join(process.env.MESHOPT, 'index.js'))); await S.ready; S.useExperimentalFeatures = true;
const q = JSON.parse(readFileSync(0)), pos = new Float32Array(q.pos), at = new Float32Array(q.attr), out = [];
for (const j of q.jobs) { const idx = new Uint32Array(j.idx); if (idx.length <= j.target * 3) { out.push([...idx]); continue; } const [r] = S.simplifyWithAttributes(idx, pos, 3, at, 5, [.35, .35, .35, .2, .2], null, j.target * 3, j.err || .02, ['LockBorder']); out.push([...r]); }
process.stdout.write(JSON.stringify(out));
