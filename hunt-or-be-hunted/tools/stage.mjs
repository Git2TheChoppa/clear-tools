// Collects exactly the files a published copy needs into a folder, adds preload hints, and checks them against the host's rules.
//   node tools/stage.mjs OUTDIR
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, copyFileSync, chmodSync } from 'node:fs';
import { dirname, join, relative, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = resolve(process.argv[2] || '');
if (!process.argv[2] || OUT === ROOT || ROOT.startsWith(OUT + '/')) { console.error('usage: node tools/stage.mjs OUTDIR (a folder outside the game)'); process.exit(2); }
if (existsSync(OUT)) { if (!existsSync(join(OUT, '.staged'))) { if (readdirSync(OUT).length) { console.error(`${OUT} is not empty and was not made by this script`); process.exit(2); } } rmSync(OUT, { recursive: true }); }
const read = (p) => readFileSync(join(ROOT, p), 'utf8'), problems = [], notes = [];

// ---- follow the imports from the page ----
const seen = new Map(), eager = [];                              // path -> source
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
function visit(p, now) {
  if (p.startsWith('js/dev/')) return; if (!existsSync(join(ROOT, p))) { problems.push(`missing file: ${p}`); return; }
  if (now && !eager.includes(p)) eager.push(p); else if (seen.has(p)) return; if (seen.has(p) && seen.get(p).now >= +now) return;
  const src = read(p); seen.set(p, { now: +now }); if (p.startsWith('vendor/')) return; const at = (s) => (s === 'three' ? 'vendor/three.module.min.js' : posix.normalize(posix.join(posix.dirname(p), s))), code = strip(src);
  for (const m of code.matchAll(/(?:^|[;\s}])(?:import|export)\s*(?:[\w*${}\s,]+from\s*)?['"]([^'"]+)['"]/g)) if (m[1] === 'three' || m[1].startsWith('.')) visit(at(m[1]), now);
  for (const m of code.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) if (m[1].startsWith('.')) visit(at(m[1]), now);
  for (const m of code.matchAll(/new URL\(\s*['"](\.[^'"]+\.js)['"]\s*,\s*import\.meta\.url/g)) visit(at(m[1]), false);
  for (const m of code.matchAll(/\bload\(\s*['"]\w+['"]\s*,\s*['"](\.[^'"]+)['"]/g)) visit(at(m[1]), now);
}
visit('js/main.js', true);
const html = read('index.html'), css = [...html.matchAll(/href="(css\/[^"]+)"/g)].map((m) => m[1]);
const files = ['index.html', ...css, ...seen.keys()];
const walk = (d) => readdirSync(join(ROOT, d)).flatMap((f) => { const p = d + '/' + f; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
for (const p of [...walk('js'), ...walk('css')]) if (!files.includes(p) && !p.startsWith('js/dev/')) notes.push(`not used by the game: ${p}`);

// ---- rules of the place it is published to ----
const rules = [[/\b(?:alert|confirm|prompt)\(/, 'browser dialog'], [/window\.open\(/, 'new window'], [/navigator\.share\b/, 'web share'], [/https?:\/\/(?!www\.w3\.org|fonts\.googleapis\.com|fonts\.gstatic\.com|localhost|127\.0\.0\.1)[\w.-]+/, 'outside address'], [/\bclaude-(?:opus|sonnet|haiku|fable)/i, 'model name']];
let bytes = 0; for (const p of files) { const s = statSync(join(ROOT, p)).size; bytes += s; if (s > 30e6) problems.push(`${p} is ${(s / 1e6).toFixed(1)} MB`); if (p.startsWith('vendor/')) continue; const code = p.endsWith('.js') ? strip(read(p)) : read(p); for (const [re, what] of rules) { const m = code.match(re); if (m) problems.push(`${what} in ${p}: ${m[0]}`); } }
const about = html.match(/<meta name="claude:search" content="([^"]*)"/)?.[1] || ''; if (!about || about.length > 600) problems.push(`search description is ${about.length} characters`);
if (!/^<!DOCTYPE html>/i.test(html)) problems.push('index.html does not start with a doctype'); if (files.length > 250) problems.push(`${files.length} files (limit 256)`); if (bytes > 60e6) problems.push(`${(bytes / 1e6).toFixed(1)} MB (limit 64)`);

for (const p of files) { mkdirSync(dirname(join(OUT, p)), { recursive: true }); copyFileSync(join(ROOT, p), join(OUT, p)); }
const hints = eager.filter((p) => p !== 'js/main.js').map((p) => `<link rel="modulepreload" href="${p === 'vendor/three.module.min.js' ? './' : ''}${p}">`).join('\n');
writeFileSync(join(OUT, 'index.html'), html.replace('</head>', `${hints}\n</head>`)); writeFileSync(join(OUT, '.staged'), ''); for (const p of files) chmodSync(join(OUT, p), 0o644);
const list = files.map((p) => ({ as: p, path: join(OUT, p) })); writeFileSync(OUT + '.files.json', JSON.stringify(list));
console.log(`${files.length} files, ${(bytes / 1e6).toFixed(2)} MB, ${eager.length} preloaded -> ${OUT}`); const big = files.map((p) => [statSync(join(ROOT, p)).size, p]).sort((a, b) => b[0] - a[0]).slice(0, 6); console.log('largest: ' + big.map(([s, p]) => `${p} ${(s / 1e3).toFixed(0)}k`).join(', '));
for (const n of notes) console.log('note: ' + n); for (const p of problems) console.log('PROBLEM: ' + p); process.exit(problems.length ? 1 : 0);
