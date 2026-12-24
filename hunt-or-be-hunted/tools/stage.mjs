// Builds the published copy: the whole game in a handful of files, checked against the rules of the place it is published to.
//   npm i --no-save --prefix SOMEDIR esbuild        once, anywhere
//   node tools/stage.mjs OUTDIR --esbuild SOMEDIR
// Nothing else needs a build: the game itself runs straight from its source files (tools/serve.mjs).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, chmodSync } from 'node:fs';
import { createRequire } from 'node:module'; import { join, relative, resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { arg, root as ROOT } from './lib.mjs';

const OUT = resolve(process.argv[2] || ''), usage = (m) => { console.error(m); process.exit(2); };
if (!process.argv[2] || OUT === ROOT || ROOT.startsWith(OUT + '/') || OUT.startsWith(ROOT + '/')) usage('usage: node tools/stage.mjs OUTDIR --esbuild DIR   (OUTDIR: a folder outside the game)');
if (existsSync(OUT)) { if (!existsSync(join(OUT, '.staged'))) { if (readdirSync(OUT).length) usage(`${OUT} is not empty and was not made by this script`); } rmSync(OUT, { recursive: true }); }
let esbuild; try { esbuild = createRequire(join(resolve(arg('esbuild', ROOT)), 'x.js'))('esbuild'); } catch { usage('esbuild not found: npm i --no-save --prefix SOMEDIR esbuild, then pass --esbuild SOMEDIR'); }
const read = (p) => readFileSync(join(ROOT, p), 'utf8'), problems = [], notes = []; let html = read('index.html'); mkdirSync(join(OUT, 'app'), { recursive: true });

// ---- scripts ----
const entry = { main: 'js/main.js', worker: 'js/audio/worker.js' }; for (const m of html.matchAll(/import\('\.\/(js\/[^']+)'\)/g)) entry[m[1].replace(/^js\/|\.js$/g, '').replace(/\//g, '-')] = m[1];
const built = await esbuild.build({ absWorkingDir: ROOT, entryPoints: Object.entries(entry).map(([out, p]) => ({ in: p, out })), outdir: join(OUT, 'app'), bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', charset: 'utf8', legalComments: 'eof', alias: { three: './vendor/three.module.min.js' }, chunkNames: '[name]-[hash]', metafile: true, logLevel: 'silent',
  plugins: [{ name: 'missing', setup: (b) => b.onResolve({ filter: /^\.\.?\// }, (a) => { if (a.kind === 'dynamic-import' && !existsSync(resolve(a.resolveDir, a.path))) { problems.push(`missing module: ${a.path}`); return { path: a.path, external: true }; } }) }] }).catch((e) => { console.error(e.message); process.exit(1); });
for (const w of built.warnings) notes.push(`${w.text} (${w.location?.file}:${w.location?.line})`);
const outputs = Object.fromEntries(Object.entries(built.metafile.outputs).map(([k, v]) => [relative(OUT, resolve(ROOT, k)), v])), short = (p) => relative(OUT, resolve(ROOT, p));

// ---- what to fetch before anything runs: everything the loading screen needs, and the title ----
const now = new Set(), follow = (p, from) => { if (now.has(p) || !outputs[p]) return; const src = outputs[p].entryPoint || ''; if (src.startsWith('js/dev/')) return; now.add(p); for (const i of outputs[p].imports) if (i.kind === 'import-statement' || from === 'page') follow(short(i.path), i.kind === 'import-statement' ? from : 'module'); }; follow('app/main.js', 'page'); for (const p in outputs) if (outputs[p].entryPoint === 'js/ui/title.js') follow(p, 'module');

// ---- styles and page ----
const sheets = [...html.matchAll(/<link[^>]+href="(css\/[^"]+)"[^>]*>\n?/g)], css = sheets.map((m) => read(m[1])).join('\n'); if (/@import/.test(css)) problems.push('@import in a style sheet'); writeFileSync(join(OUT, 'app/style.css'), (await esbuild.transform(css, { loader: 'css', minify: true, charset: 'utf8' })).code);
sheets.forEach((m, i) => { html = html.replace(m[0], i ? '' : '<link rel="stylesheet" href="app/style.css">\n'); }); html = html.replace(/^.*<script type="importmap">.*<\/script>\n/m, '');
for (const [out, p] of Object.entries(entry)) html = html.split(`./${p}`).join(`./app/${out}.js`).split(`"${p}"`).join(`"app/${out}.js"`); if (html.includes('js/main.js') || html.includes('./js/')) problems.push('index.html still points at the source files');
html = html.replace('</head>', [...now].map((p) => `<link rel="modulepreload" href="${p}">`).join('\n') + '\n</head>'); writeFileSync(join(OUT, 'index.html'), html);

// ---- rules of the place it is published to, checked in the source, where the names still mean something ----
const strip = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), rules = [[/(?<![\w.])(?:alert|confirm|prompt)\(/, 'browser dialog'], [/window\.open\(/, 'new window'], [/navigator\.share\b/, 'web share'], [/https?:\/\/(?!www\.w3\.org|fonts\.googleapis\.com|fonts\.gstatic\.com|localhost|127\.0\.0\.1)[\w.-]+/, 'outside address'], [/\bclaude-(?:opus|sonnet|haiku|fable)/i, 'model name']];
const used = Object.keys(built.metafile.inputs); for (const p of ['index.html', ...sheets.map((m) => m[1]), ...used]) { if (p.startsWith('vendor/')) continue; const code = p.endsWith('.js') ? strip(read(p)) : read(p); for (const [re, what] of rules) { const m = code.match(re); if (m) problems.push(`${what} in ${p}: ${m[0]}`); } }
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); for (const f of walk(join(ROOT, 'js')).concat(walk(join(ROOT, 'css')))) { const p = relative(ROOT, f); if (!used.includes(p) && !sheets.some((m) => m[1] === p) && !p.endsWith('.mjs')) notes.push(`not used by the game: ${p}`); }
const about = html.match(/<meta name="claude:search" content="([^"]*)"/)?.[1] || ''; if (!about || about.length > 600) problems.push(`search description is ${about.length} characters`); if (!/^<!DOCTYPE html>/i.test(html)) problems.push('index.html does not start with a doctype');
const files = walk(OUT), size = (f) => statSync(f).size, bytes = files.reduce((n, f) => n + size(f), 0); for (const f of files) { chmodSync(f, 0o644); if (size(f) > 30e6) problems.push(`${f} is ${(size(f) / 1e6).toFixed(1)} MB`); } if (files.length > 250) problems.push(`${files.length} files (limit 256)`); if (bytes > 60e6) problems.push(`${(bytes / 1e6).toFixed(1)} MB (limit 64)`);
writeFileSync(join(OUT, '.staged'), ''); writeFileSync(OUT + '.files.json', JSON.stringify(files.map((f) => ({ as: relative(OUT, f), path: f }))));
console.log(`${used.length} modules -> ${files.length} files, ${(bytes / 1e6).toFixed(2)} MB, ${now.size} fetched first (${([...now].reduce((n, p) => n + size(join(OUT, p)), 0) / 1e6).toFixed(2)} MB) -> ${OUT}`); console.log('largest: ' + files.map((f) => [size(f), f]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([s, f]) => `${relative(OUT, f)} ${(s / 1e3).toFixed(0)}k`).join(', '));
for (const n of notes) console.log('note: ' + n); for (const p of problems) console.log('PROBLEM: ' + p); process.exit(problems.length ? 1 : 0);
