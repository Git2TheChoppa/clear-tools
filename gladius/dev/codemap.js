// codemap.js [file] — line-numbered index: CSS blocks, HTML screens, script sections, top-level declarations and functions, Bus events (emit -> listeners)
const fs = require('fs'), f = process.argv[2] || require('path').resolve(__dirname, '../index.html'), L = fs.readFileSync(f, 'utf8').split('\n'), ev = {};
let mode = '';
L.forEach((l, i) => {
  const n = i + 1; let m; if (l.length > 200000) return;
  if ((m = /^\/\* -{6,} (.+?) \*\/$/.exec(l))) return console.log(`CSS L${n}  ${m[1]}`);
  if ((m = /^\s*<section id="([^"]+)"/.exec(l))) return console.log(`HTML L${n}  section#${m[1]}`);
  if ((m = /^\/\/ -{20,} (.+)$/.exec(l))) { mode = 'js'; return console.log(`\n## L${n}  ${m[1]}`); }
  if (mode !== 'js') return;
  if ((m = /^(const|let|class|function) ([A-Za-z_$][\w$]*)/.exec(l))) console.log(`  L${n}  ${m[1]} ${m[2]}`);
  else if ((m = /^ {2,4}(?:async )?function\*? ([\w$]+)\(([^)]*)\)/.exec(l))) console.log(`    L${n}  ${m[1]}(${m[2].slice(0, 60)})`);
  else if ((m = /^ {2,4}(?:static |get |set )?([a-z_$][\w$]*)\(([^)]*)\) \{/.exec(l)) && !/^(if|for|while|switch|catch|return)$/.test(m[1])) console.log(`    L${n}  .${m[1]}(${m[2].slice(0, 60)})`);
  for (const r of l.matchAll(/Bus\.emit\('([\w:]+)'/g)) ((ev[r[1]] = ev[r[1]] || { e: [], o: [] }).e.push(n)); for (const r of l.matchAll(/Bus\.on\('([\w:]+)'/g)) ((ev[r[1]] = ev[r[1]] || { e: [], o: [] }).o.push(n));
});
console.log('\n## Bus events (emit lines -> listener lines)'); for (const k of Object.keys(ev).sort()) console.log(`  ${k}: ${ev[k].e.join(',') || '-'} -> ${ev[k].o.join(',') || '-'}`);
