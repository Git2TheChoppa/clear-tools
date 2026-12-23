// embed.js — put baked assets into ../index.html, one line each, between the assets:start / assets:end markers.
//   node embed.js name=path [name=path ...]      add or replace        node embed.js --rm name [...]     remove        node embed.js --list
const fs = require('fs'), path = require('path'), F = process.env.GLADIUS || path.resolve(__dirname, '../index.html');
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };
let h = fs.readFileSync(F, 'utf8'); const a = '<!-- assets:start', b = '<!-- assets:end -->', i = h.indexOf('\n', h.indexOf(a)) + 1, j = h.indexOf(b);
if (i <= 0 || j < 0) throw new Error('markers not found');
const map = new Map(h.slice(i, j).split('\n').filter(Boolean).map((l) => [/id="as-([^"]+)"/.exec(l)[1], l])), args = process.argv.slice(2);
if (args[0] === '--list') { for (const [k, l] of map) console.log(k.padEnd(28), (l.length / 1024).toFixed(1) + ' KB'); console.log('total', ([...map.values()].reduce((n, l) => n + l.length, 0) / 1024).toFixed(0) + ' KB'); process.exit(); }
if (args[0] === '--rm') for (const n of args.slice(1)) map.delete(n);
else for (const x of args) { const k = x.indexOf('='), n = x.slice(0, k), p = x.slice(k + 1); map.set(n, `<script type="text/plain" id="as-${n}" data-mime="${MIME[path.extname(p)] || 'application/octet-stream'}">${fs.readFileSync(p).toString('base64')}</script>`); }
h = h.slice(0, i) + [...map.keys()].sort().map((k) => map.get(k) + '\n').join('') + h.slice(j); fs.writeFileSync(F, h);
console.log('embedded', args.length, 'asset argument(s); page is now', (h.length / 1048576).toFixed(2), 'MB');
